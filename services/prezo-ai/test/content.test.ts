// The card must carry real information: a headline that states what happened, concrete facts, a link,
// and an opening line that mentions the specific item. Never a bare question.
import { describe, expect, it } from 'vitest'
import { buildCard } from '../src/agent/agent.js'
import { resolveUrl } from '../src/agent/sourceCheck.js'
import { createTools } from '../src/agent/tools.js'
import { MockLlm } from '../src/llm/mock.js'
import { attachCitations, parseItemLine } from '../src/tools/news.js'
import { doctor, mockConfig, pack } from './helpers.js'

const deps = () => { const llm = new MockLlm(); const config = mockConfig(); return { llm, config, tools: createTools(config, llm) } }

describe('card content: information first', () => {
  it('every angle has a headline that is a statement, not a question', async () => {
    const p = pack(); const r = await buildCard(p, p.doctors[0], deps())
    if (!r.ok) throw new Error(r.reason)
    for (const a of r.card.angles) { expect(a.headline.length).toBeGreaterThan(10); expect(a.headline.trim().endsWith('?')).toBe(false) }
  })

  it('academic, personal, local and news angles carry at least 3 concrete facts; every angle has at least 2', async () => {
    const p = pack(); const r = await buildCard(p, p.doctors[0], deps())
    if (!r.ok) throw new Error(r.reason)
    for (const a of r.card.angles) expect(a.know.length).toBeGreaterThanOrEqual(2)
    for (const a of r.card.angles.filter((x) => ['academic', 'personal', 'local', 'news'].includes(x.type))) expect(a.know.length).toBeGreaterThanOrEqual(3)
  })

  it('the opening line mentions the specific item (the headline), except for the doctor\'s own moment', async () => {
    const p = pack(); const r = await buildCard(p, p.doctors[0], deps())
    if (!r.ok) throw new Error(r.reason)
    for (const a of r.card.angles.filter((x) => x.type !== 'moment')) expect(a.spark).toContain(a.headline)
  })

  it('the personal angle brings the real story about the doctor\'s interest, with a link', async () => {
    const p = pack([doctor({ interests: ['cricket'], open_signals: [] })]); const r = await buildCard(p, p.doctors[0], deps())
    if (!r.ok) throw new Error(r.reason)
    const a = r.card.angles.find((x) => x.type === 'personal')!
    expect(a.headline).toMatch(/Team A beat Team B/)
    expect(a.source.url).toMatch(/espncricinfo/)
    expect(a.know.join(' ')).toMatch(/Player X/)
  })

  it('the news angle covers local trending and important health news', async () => {
    const p = pack(); const r = await buildCard(p, p.doctors[0], deps())
    if (!r.ok) throw new Error(r.reason)
    expect(r.card.angles.find((x) => x.type === 'news')!.headline).toMatch(/Trending in Chennai/)
  })

  it('mock content is always marked as a demo, so it is never mistaken for real news', async () => {
    const p = pack(); const r = await buildCard(p, p.doctors[0], deps())
    if (!r.ok) throw new Error(r.reason)
    // official sources (the doctor's moment) are real links; everything fetched or written by mock mode is a demo
    for (const a of r.card.angles.filter((x) => x.source.kind === 'external' && x.type !== 'moment')) { expect(a.sample).toBe(true); expect(a.headline).toMatch(/\[Demo\]/) }
  })
})

describe('the doctor\'s moment uses the right signal', () => {
  it('a doctor with an interest signal AND a new-clinic signal gets a new-clinic moment, not a generic one', async () => {
    const d = doctor({ open_signals: [{ type: 'interest', detail: 'Interested in cricket' }, { type: 'new_clinic', detail: 'Planning a new clinic' }] })
    const r = await buildCard(pack([d]), d, deps())
    if (!r.ok) throw new Error(r.reason)
    const m = r.card.angles.find((a) => a.type === 'moment')!
    expect(m.headline).toMatch(/registration|clinic|notifications|waste/i)
    expect(m.spark).toMatch(/clinic/i)
    expect(m.know.join(' ')).not.toMatch(/Interested in cricket/)
  })
})

describe('news parsing', () => {
  it('splits HEADLINE || FACTS || DATE', () => {
    expect(parseItemLine('India beat NZ by 5 wickets || Won with 12 balls left; Rohit made 87; Series 1-1 || 2026-11-19'))
      .toEqual({ headline: 'India beat NZ by 5 wickets', facts: ['Won with 12 balls left', 'Rohit made 87', 'Series 1-1'], date: '2026-11-19' })
  })
  it('keeps a headline that starts with a number (list markers are stripped, digits in the headline are not)', () => {
    const text = '1. 5 wickets fell in 10 overs || a; b; c || unknown\n- 87 off 64 balls || d; e; f || unknown'
    const r = attachCitations(text, [{ uri: 'https://x.org/a', title: 'x.org' }], [{ start: 0, end: Buffer.byteLength(text), chunkIndices: [0] }])
    expect(r.map((x) => x.line.split('||')[0].trim())).toEqual(['5 wickets fell in 10 overs', '87 off 64 balls'])
  })
  it('falls back gracefully when the line has no separators', () => {
    expect(parseItemLine('Rain expected in Chennai: heavy showers on Friday').headline).toBe('Rain expected in Chennai')
  })
})

describe('exact article link', () => {
  it('replaces a redirect link with the final article URL', async () => {
    const f = (async () => { const r = new Response('', { status: 206 }); Object.defineProperty(r, 'url', { value: 'https://www.espncricinfo.com/story/abc-123' }); return r }) as unknown as typeof fetch
    expect(await resolveUrl('https://vertexaisearch.cloud.google.com/grounding-api-redirect/xyz', f)).toBe('https://www.espncricinfo.com/story/abc-123')
  })
  it('keeps the original link when it cannot be resolved', async () => {
    const boom = (async () => { throw new Error('blocked') }) as unknown as typeof fetch
    const nf = (async () => new Response('', { status: 404 })) as unknown as typeof fetch
    expect(await resolveUrl('https://a.org/x', boom)).toBe('https://a.org/x')
    expect(await resolveUrl('https://a.org/x', nf)).toBe('https://a.org/x')
  })
})
