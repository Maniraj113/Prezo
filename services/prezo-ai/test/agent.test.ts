import { describe, expect, it } from 'vitest'
import { buildCard } from '../src/agent/agent.js'
import { createTools } from '../src/agent/tools.js'
import { validateAngles } from '../src/agent/validate.js'
import { Card } from '../src/contract.js'
import { MockLlm } from '../src/llm/mock.js'
import { doctor, mockConfig, pack } from './helpers.js'

const deps = () => { const llm = new MockLlm(); const config = mockConfig(); return { llm, config, tools: createTools(config, llm) } }

describe('card agent (mock mode)', () => {
  it('builds a valid card with at least 3 different angle types', async () => {
    const p = pack()
    const r = await buildCard(p, p.doctors[0], deps())
    expect(r.ok).toBe(true)
    if (!r.ok) return
    expect(() => Card.parse(r.card)).not.toThrow()
    expect(new Set(r.card.angles.map((a) => a.type)).size).toBeGreaterThanOrEqual(3)
    expect(r.card.angles.length).toBeLessThanOrEqual(5)
  })

  it('covers all five angle types when everything is known: academic, personal, local, news, moment', async () => {
    const p = pack()
    const r = await buildCard(p, p.doctors[0], deps())
    if (!r.ok) throw new Error(r.reason)
    expect(r.card.angles.map((a) => a.type).sort()).toEqual(['academic', 'local', 'moment', 'news', 'personal'])
    expect(r.card.meta.tool_calls).toBeLessThanOrEqual(6)
  })

  it('includes the news angle (local trending and important health news) with a source link', async () => {
    const p = pack([doctor({ open_signals: [] })])
    const r = await buildCard(p, p.doctors[0], deps())
    expect(r.ok).toBe(true)
    if (!r.ok) return
    const news = r.card.angles.find((a) => a.type === 'news')
    expect(news).toBeTruthy()
    expect(news!.source.url).toMatch(/^https?:\/\//)
  })

  it('puts the moment angle first for a doctor planning a new clinic and links official sources', async () => {
    const p = pack()
    const r = await buildCard(p, p.doctors[0], deps())
    if (!r.ok) throw new Error(r.reason)
    expect(r.card.angles[0].type).toBe('moment')
    expect(r.card.angles[0].source.url).toMatch(/nmc\.org\.in|mohfw\.gov\.in|cpcb\.nic\.in/)
  })

  it('every non-personal, non-moment angle has an external source link; model output never sets URLs', async () => {
    const p = pack()
    const r = await buildCard(p, p.doctors[0], deps())
    if (!r.ok) throw new Error(r.reason)
    for (const a of r.card.angles) {
      if (['academic', 'local', 'news'].includes(a.type)) { expect(a.source.kind).toBe('external'); expect(a.source.url).toBeTruthy() }
    }
  })

  it('writes the spark line in the rep\'s language (Tamil, Malayalam, Hindi)', async () => {
    const scripts: Record<string, RegExp> = { ta: /[஀-௿]/, ml: /[ഀ-ൿ]/, hi: /[ऀ-ॿ]/ }
    for (const lang of ['ta', 'ml', 'hi'] as const) {
      const p = pack([doctor()], lang)
      const r = await buildCard(p, p.doctors[0], deps())
      if (!r.ok) throw new Error(r.reason)
      expect(r.card.spark_language).toBe(lang)
      expect(r.card.angles.every((a) => scripts[lang].test(a.spark))).toBe(true)
    }
  })

  it('marks sample content in mock mode', async () => {
    const p = pack()
    const r = await buildCard(p, p.doctors[0], deps())
    if (!r.ok) throw new Error(r.reason)
    expect(r.card.meta.mode).toBe('mock')
    expect(r.card.angles.some((a) => a.sample)).toBe(true)
  })

  it('treats guessed interests as a guess, never as fact', async () => {
    const p = pack([doctor({ interests: [], age_band: 'senior', open_signals: [] })])
    const r = await buildCard(p, p.doctors[0], deps())
    if (!r.ok) throw new Error(r.reason)
    const personal = r.card.angles.find((a) => a.type === 'personal')!
    expect(personal.know.join(' ')).toMatch(/guess/i)
    expect(personal.source.url).toMatch(/^https?:\/\//)
  })

  it('refuses to make a card when fewer than 3 angle types are possible', async () => {
    const d = doctor({ locality: {}, interests: [], age_band: 'unknown', open_signals: [] })
    const r = await buildCard(pack([d]), d, deps())
    expect(r.ok).toBe(false)
    if (!r.ok) expect(r.reason).toMatch(/insufficient_context/)
  })

  it('caps tool calls', async () => {
    const d = deps(); d.config.maxToolCalls = 2
    const p = pack()
    const r = await buildCard(p, p.doctors[0], d)
    if (!r.ok) throw new Error(r.reason)
    expect(r.card.meta.tool_calls).toBeLessThanOrEqual(2)
  })

  it('a failing tool does not break the card; it is recorded as a warning', async () => {
    const d = deps()
    const base = d.tools
    d.tools = { run: async (c) => { if (c.tool === 'pubmed') throw new Error('boom'); return base.run(c) } }
    const p = pack()
    const r = await buildCard(p, p.doctors[0], d)
    if (!r.ok) throw new Error(r.reason)
    expect(r.card.meta.warnings.join(' ')).toMatch(/pubmed/)
    expect(new Set(r.card.angles.map((a) => a.type)).size).toBeGreaterThanOrEqual(3)
  })

  it('drops an angle whose link does not resolve and still needs 3 types', async () => {
    const d = { ...deps(), checkUrl: async (u: string) => !u.includes('pubmed') }
    d.config = { ...d.config, sourceCheck: true }
    const p = pack()
    const r = await buildCard(p, p.doctors[0], d)
    if (!r.ok) throw new Error(r.reason)
    expect(r.card.angles.find((a) => a.type === 'academic')).toBeUndefined()
    expect(new Set(r.card.angles.map((a) => a.type)).size).toBeGreaterThanOrEqual(3)
  })
})

describe('validation rules', () => {
  const base = { headline: 'h', spark: 's', know: ['k'], quick: 'q', deeper: 'd', bring_next_time: 'b' }
  it('rejects fewer than 3 types and repeated types', () => {
    const a = { ...base, type: 'academic' as const, source: { name: 'x', url: 'https://x.org', kind: 'external' as const } }
    expect(validateAngles([a, a]).join()).toMatch(/at least 3/)
    expect(validateAngles([a, a]).join()).toMatch(/must not repeat/)
  })
  it('requires a link for academic, local and news', () => {
    const noLink = { ...base, source: { name: 'Visit notes', kind: 'visit_note' as const } }
    const angles = [{ ...noLink, type: 'academic' as const }, { ...noLink, type: 'news' as const }, { ...noLink, type: 'personal' as const }]
    expect(validateAngles(angles).join()).toMatch(/academic: needs a source link/)
    expect(validateAngles(angles).join()).toMatch(/news: needs a source link/)
  })
})
