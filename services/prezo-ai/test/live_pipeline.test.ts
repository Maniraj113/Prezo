// Simulates LIVE mode end to end with a fake Gemini, fake PubMed and fake web. Nothing touches the internet.
// It proves the plumbing: grounded news -> exact article link -> headline and facts -> card. It cannot prove Gemini's quality.
import { describe, expect, it } from 'vitest'
import { buildServer } from '../src/server.js'
import { loadConfig } from '../src/config.js'
import { Card } from '../src/contract.js'
import { doctor, pack } from './helpers.js'

process.env.NODE_ENV = 'test'
const REDIRECT = 'https://vertexaisearch.cloud.google.com/grounding-api-redirect/AAAA1111'
const ARTICLE = 'https://www.espncricinfo.com/story/india-beat-new-zealand-2nd-odi-1234567'
const GROUNDED_TEXT = [
  'India beat New Zealand by 5 wickets in the 2nd ODI || Result: India won by 5 wickets with 12 balls to spare; Top scorer: Rohit Sharma 87 off 64 balls; Series level at 1-1 || 2026-11-19',
  'Bumrah took 3 for 28 in the opening spell || 3 wickets for 28 runs; Player of the match: Jasprit Bumrah; Next match in Pune on 22 November || 2026-11-19',
  'Kohli passes 14000 ODI runs || Reached the milestone in the 41st over; Third fastest to the mark; Crowd of 38,000 at the ground || 2026-11-19',
].join('\n')
const XML = `<PubmedArticleSet><PubmedArticle><MedlineCitation><PMID>111</PMID><Article><Journal><JournalIssue><PubDate><Year>2025</Year></PubDate></JournalIssue></Journal>
<ArticleTitle>Vitamin D supplementation and respiratory infections in children</ArticleTitle><Abstract><AbstractText>In a randomised trial of 1,200 children, daily supplementation reduced the rate of respiratory infections by 14 percent compared with placebo over 12 months.</AbstractText></Abstract></Article></MedlineCitation></PubmedArticle></PubmedArticleSet>`

const gem = (obj: unknown, extra: object = {}) => new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text: typeof obj === 'string' ? obj : JSON.stringify(obj) }] }, ...extra }] }))
const withUrl = (r: Response, url: string) => { Object.defineProperty(r, 'url', { value: url }); return r }

function fakeWeb(): { fetch: typeof fetch; groundedCalls: string[] } {
  const groundedCalls: string[] = []
  const f = (async (input: string | URL | Request, init?: RequestInit) => {
    const url = String(input)
    if (url.includes('generativelanguage.googleapis.com')) {
      const body = JSON.parse(String(init!.body))
      const sys: string = body.systemInstruction.parts[0].text
      const user: string = body.contents[0].parts[0].text
      if (body.tools) { // grounded search (news)
        groundedCalls.push(user)
        const n = Buffer.byteLength(GROUNDED_TEXT, 'utf8')
        return gem(GROUNDED_TEXT, { groundingMetadata: { groundingChunks: [{ web: { uri: REDIRECT, title: 'espncricinfo.com' } }], groundingSupports: [{ segment: { startIndex: 0, endIndex: n }, groundingChunkIndices: [0] }] } })
      }
      const input = JSON.parse(user.split('INPUT:\n')[1])
      if (sys.includes('plan research')) return gem({ calls: input.default_plan })
      if (sys.includes('write a talk card')) {
        const angles = input.wanted.flatMap((type: string) => {
          const ev = input.evidence.find((e: { angle: string; kind: string }) => e.angle === type && e.kind !== 'visit_note') ?? input.evidence.find((e: { angle: string }) => e.angle === type)
          if (!ev) return []
          return [{ type, evidence_id: ev.id, headline: ev.title, spark: `${ev.title}: did you see it?`, know: (ev.facts?.length ? ev.facts : [ev.snippet]).slice(0, 4), quick: ev.title, deeper: `${ev.title}. ${ev.snippet}`, bring_next_time: 'Follow up next visit.' }]
        })
        return gem({ why: 'fake', angles })
      }
      return gem({ signals: [] })
    }
    if (url.includes('esearch.fcgi')) return new Response(JSON.stringify({ esearchresult: { idlist: ['111'] } }))
    if (url.includes('efetch.fcgi')) return new Response(XML)
    if (url === REDIRECT) return withUrl(new Response('', { status: 206 }), ARTICLE) // Google's redirect -> the exact article
    return new Response('', { status: 200 }) // every other link "resolves"
  }) as unknown as typeof fetch
  return { fetch: f, groundedCalls }
}

describe('live pipeline (fake Gemini, fake web)', () => {
  const cfg = () => loadConfig({ AI_MODE: 'live', GEMINI_API_KEY: 'test-key', GEMINI_MODEL: 'fake-model' } as NodeJS.ProcessEnv)

  it('builds a real-looking card: exact headline, concrete facts, and the exact article link', async () => {
    const web = fakeWeb()
    const app = buildServer(cfg(), { fetchImpl: web.fetch }); await app.ready()
    const r = await app.inject({ method: 'POST', url: '/v1/cards:generate', payload: pack([doctor({ open_signals: [] })]) })
    const body = r.json()
    expect(body.failures).toEqual([])
    const card = Card.parse(body.cards[0])
    expect(card.meta.mode).toBe('live')
    expect(card.angles.map((a) => a.type).sort()).toEqual(expect.arrayContaining(['academic', 'personal', 'news', 'local']))

    const personal = card.angles.find((a) => a.type === 'personal')!
    expect(personal.headline).toBe('India beat New Zealand by 5 wickets in the 2nd ODI')
    expect(personal.know.join(' ')).toMatch(/Rohit Sharma 87 off 64 balls/)
    expect(personal.source.url).toBe(ARTICLE) // the article itself, not Google's redirect link
    expect(personal.published).toBe('2026-11-19')
    expect(personal.spark).toContain('India beat New Zealand')
    expect(personal.sample).toBeUndefined() // real content is never marked as a demo

    const academic = card.angles.find((a) => a.type === 'academic')!
    expect(academic.source.url).toBe('https://pubmed.ncbi.nlm.nih.gov/111/')
    expect(academic.headline).toMatch(/Vitamin D supplementation/)
    expect(academic.know.join(' ')).toMatch(/1,200 children|14 percent/)
    await app.close()
  })

  it('asks for specific facts, not a vague topic (the cricket query names teams, scores and performers)', async () => {
    const web = fakeWeb()
    const app = buildServer(cfg(), { fetchImpl: web.fetch }); await app.ready()
    await app.inject({ method: 'POST', url: '/v1/cards:generate', payload: pack([doctor({ open_signals: [], interests: ['cricket'] })]) })
    const q = web.groundedCalls.join(' | ')
    expect(q).toMatch(/cricket/i)
    expect(web.groundedCalls.some((c) => /teams|score|performers/i.test(c))).toBe(true)
    await app.close()
  })

  it('drops an angle whose link cannot be opened, instead of showing a dead link', async () => {
    const web = fakeWeb()
    const dead = ((i: string | URL | Request, init?: RequestInit) => (String(i).startsWith('https://pubmed.ncbi.nlm.nih.gov/111') ? Promise.resolve(new Response('', { status: 404 })) : web.fetch(i, init))) as typeof fetch
    const app = buildServer(cfg(), { fetchImpl: dead }); await app.ready()
    const body = (await app.inject({ method: 'POST', url: '/v1/cards:generate', payload: pack([doctor({ open_signals: [] })]) })).json()
    expect(body.cards[0].angles.find((a: { type: string }) => a.type === 'academic')).toBeUndefined()
    expect(new Set(body.cards[0].angles.map((a: { type: string }) => a.type)).size).toBeGreaterThanOrEqual(3)
    await app.close()
  })
})
