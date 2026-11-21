import { describe, expect, it } from 'vitest'
import { buildCard, makeDefaultPlan } from '../src/agent/agent.js'
import { fallbackBrief, parseBrief, researchBrief } from '../src/agent/research.js'
import { createTools } from '../src/agent/tools.js'
import { loadConfig } from '../src/config.js'
import { MockLlm } from '../src/llm/mock.js'
import type { GroundedResult } from '../src/llm/types.js'
import { doctor, mockConfig, pack } from './helpers.js'

const BRIEF = ['PROFILE: A senior hand surgeon and journal editor at a large hospital.', 'PERSONA: Evidence-first academic.', 'ACADEMIC_QUERY: outcomes of microsurgical nerve repair', 'NEWS_QUERY: new techniques and trials in hand and reconstructive microsurgery', 'LOCAL_QUERY: hospital and city news that matters to a surgical practice', 'INTEREST_QUERY: cricket scores this week'].join('\n')

/** A model that returns whatever research text it is given, and records what it was asked. */
class FakeResearchLlm extends MockLlm {
  asked: string[] = []
  constructor(private text: string) { super() }
  grounded = async (req: { system: string; user: string }): Promise<GroundedResult> => { this.asked.push(req.user); return { text: this.text, chunks: [], supports: [] } }
}

describe('the research brief works for any doctor, with no specialty tables', () => {
  it('reads the six lines the model returns', () => {
    const b = parseBrief(BRIEF, doctor())
    expect(b.from_model).toBe(true)
    expect(b.academic_query).toBe('outcomes of microsurgical nerve repair')
    expect(b.persona).toMatch(/Evidence-first/)
    expect(b.news_query).toMatch(/microsurgery/)
  })

  it('falls back to plain strings from the inputs when the model answer is unusable, for ANY specialty', () => {
    for (const specialty of ['Dermatology', 'Orthopaedics', 'Psychiatry', 'Anything New']) {
      const b = parseBrief('sorry, I could not do that', doctor({ specialty, open_signals: [], locality: { city: 'Coimbatore' }, institution: 'Some Hospital' }))
      expect(b.from_model).toBe(false)
      expect(b.news_query).toContain(specialty)
      expect(b.local_query).toContain('Coimbatore')
      expect(b.local_query).toContain('Some Hospital')
    }
  })

  it('the fallback uses the doctor’s own concern and therapy area, not a fixed list', () => {
    expect(fallbackBrief(doctor({ open_signals: [{ type: 'concern', detail: 'Worried about nerve injuries after surgery' }] })).academic_query).toContain('nerve injuries after surgery')
    expect(fallbackBrief(doctor({ open_signals: [], recent_products: [{ name: 'X', category: 'Calcium' }] })).academic_query).toContain('Calcium')
  })

  it('asks the model about THIS doctor, including the hospital and (when shared) the name', async () => {
    const llm = new FakeResearchLlm(BRIEF)
    const d = doctor({ specialty: 'Orthopaedics', institution: 'Ganga Hospital', doctor_name: 'Dr Example Surgeon', locality: { city: 'Coimbatore' } })
    await researchBrief(d, '2026-11-20', llm, [])
    expect(llm.asked[0]).toContain('Ganga Hospital')
    expect(llm.asked[0]).toContain('Dr Example Surgeon')
    expect(llm.asked[0]).toContain('Orthopaedics')
    expect(llm.asked[0]).toContain('2026-11-20')
  })

  it('without a grounded model it uses the fallback and does not fail', async () => {
    const b = await researchBrief(doctor(), '2026-11-20', new MockLlm(), [])
    expect(b.from_model).toBe(false)
  })

  it('the searches come from the brief, so two doctors get different searches', () => {
    const a = makeDefaultPlan(['academic', 'news', 'local'], doctor({ institution: 'Hospital A', locality: { city: 'Coimbatore' } }), '2026-11-20', [], parseBrief(BRIEF, doctor()))
    const b = makeDefaultPlan(['academic', 'news', 'local'], doctor({ institution: 'Hospital B', locality: { city: 'Chennai' } }), '2026-11-20', [], fallbackBrief(doctor({ specialty: 'Dermatology' })))
    const topic = (plan: typeof a) => plan.find((c) => c.tool === 'pubmed')!.args.topic
    expect(topic(a)).toBe('outcomes of microsurgical nerve repair')
    expect(topic(b)).not.toBe(topic(a))
    const specialist = a.find((c) => c.args.kind === 'specialist')!
    expect(specialist.args.query).toMatch(/microsurgery/)
    expect(specialist.args.institution).toBe('Hospital A')
    expect(a.some((c) => c.args.kind === 'important')).toBe(false) // the generic health-policy search is gone
  })
})

describe('generic items are dropped, not shown', () => {
  class RatingLlm extends MockLlm {
    constructor(private ratings: Record<string, number>) { super() }
    override async json<T>(req: Parameters<MockLlm['json']>[0]): Promise<T> {
      const out = (await super.json(req)) as { angles?: { type: string; relevance?: { score: number; reason: string } }[] }
      if (req.purpose === 'compose' && out.angles) out.angles.forEach((a) => { if (a.type in this.ratings) a.relevance = { score: this.ratings[a.type], reason: 'test rating' } })
      return out as T
    }
  }
  const run = async (ratings: Record<string, number>) => {
    const llm = new RatingLlm(ratings); const config = mockConfig(); const p = pack()
    return buildCard(p, p.doctors[0], { llm, config, tools: createTools(config, llm) })
  }

  it('drops an angle the writer rates as generic (1) and keeps the rest', async () => {
    const r = await run({ news: 1 })
    if (!r.ok) throw new Error(r.reason)
    expect(r.card.angles.map((a) => a.type)).not.toContain('news')
    expect(r.card.meta.warnings.join(' ')).toMatch(/dropped news: not specific to this doctor/)
    expect(r.card.angles.length).toBeGreaterThanOrEqual(3)
  })

  it('keeps angles rated 2 or 3 and records the rating on the card', async () => {
    const r = await run({ news: 2, academic: 3 })
    if (!r.ok) throw new Error(r.reason)
    expect(r.card.angles.find((a) => a.type === 'news')?.relevance?.score).toBe(2)
  })

  it('fails the card rather than showing generic content when too many angles are generic', async () => {
    const r = await run({ news: 0, academic: 0, local: 0, personal: 0 })
    expect(r.ok).toBe(false)
  })
})

describe('the independent reviewer endpoint', () => {
  it('scores each item and validates input', async () => {
    const { buildServer } = await import('../src/server.js')
    const app = buildServer(mockConfig(), { llm: new MockLlm() })
    expect((await app.inject({ method: 'POST', url: '/v1/relevance:judge', payload: {} })).statusCode).toBe(400)
    const ok = await app.inject({ method: 'POST', url: '/v1/relevance:judge', payload: { doctor: doctor(), items: [{ type: 'news', headline: 'h', facts: ['f'] }] } })
    expect(ok.statusCode).toBe(200)
    expect(ok.json().verdicts[0].type).toBe('news')
  })
})


describe('interests: the doctor, then public sources, then (last resort) a labelled guess', () => {
  it('reads interests the research found, and treats "none" as nothing', () => {
    const withInt = parseBrief(BRIEF.replace('PERSONA:', 'INTERESTS: cricket, classical music\nPERSONA:'), doctor())
    expect(withInt.interests).toEqual(['cricket', 'classical music'])
    expect(parseBrief(BRIEF.replace('PERSONA:', 'INTERESTS: none\nPERSONA:'), doctor()).interests).toEqual([])
    expect(parseBrief(BRIEF, doctor()).interests).toEqual([])
  })

  it('prefers what the doctor told the rep, then public interests, then the age-band guess', async () => {
    const { effectiveInterests } = await import('../src/agent/scoring.js')
    expect(effectiveInterests(doctor({ interests: ['temples'] }), ['cricket'])).toMatchObject({ interests: ['temples'], source: 'doctor', guessed: false })
    expect(effectiveInterests(doctor({ interests: [] }), ['cricket'])).toMatchObject({ interests: ['cricket'], source: 'public', guessed: false })
    expect(effectiveInterests(doctor({ interests: [], age_band: 'senior' }))).toMatchObject({ source: 'age_guess', guessed: true })
    expect(effectiveInterests(doctor({ interests: [], age_band: 'unknown' }))).toMatchObject({ source: 'none', interests: [] })
  })

  it('a doctor with no recorded interests gets a personal angle from a public interest found by research', async () => {
    const llm = new FakeResearchLlm(BRIEF.replace('PERSONA:', 'INTERESTS: carnatic music\nPERSONA:'))
    const config = loadConfig({ AI_MODE: 'mock', PREP_MODE: 'full' } as NodeJS.ProcessEnv); const p = pack([doctor({ interests: [], age_band: 'unknown', open_signals: [] })])
    const r = await buildCard(p, p.doctors[0], { llm, config, tools: createTools(config, llm) })
    if (!r.ok) throw new Error(r.reason)
    const personal = r.card.angles.find((a) => a.type === 'personal')
    expect(personal).toBeTruthy()
  })

  it('sends age in years so the research can judge experience', async () => {
    const llm = new FakeResearchLlm(BRIEF)
    await researchBrief(doctor({ age_years: 58 }), '2026-11-20', llm, [])
    expect(llm.asked[0]).toContain('"age_years":58')
  })
})
