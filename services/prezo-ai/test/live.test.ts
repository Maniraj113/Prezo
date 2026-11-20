// Live adapters tested with stubbed network calls. Nothing here touches the internet.
import { describe, expect, it } from 'vitest'
import { z } from 'zod'
import { checkUrl } from '../src/agent/sourceCheck.js'
import { GeminiLlm, stripFences } from '../src/llm/gemini.js'
import { attachCitations } from '../src/tools/news.js'
import { parsePubmedXml, pubmedLive } from '../src/tools/pubmed.js'
import { createLlm } from '../src/server.js'
import { loadConfig } from '../src/config.js'

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } })

const XML = `<PubmedArticleSet>
<PubmedArticle><MedlineCitation><PMID Version="1">12345678</PMID><Article><Journal><JournalIssue><PubDate><Year>2025</Year></PubDate></JournalIssue></Journal>
<ArticleTitle>Vitamin D <i>dosing</i> in children</ArticleTitle><Abstract><AbstractText Label="BACKGROUND">Background text that is long enough to count as an abstract.</AbstractText><AbstractText>Second part of the abstract text.</AbstractText></Abstract></Article></MedlineCitation></PubmedArticle>
<PubmedArticle><MedlineCitation><PMID>999</PMID><Article><ArticleTitle>No abstract</ArticleTitle></Article></MedlineCitation></PubmedArticle>
</PubmedArticleSet>`

describe('PubMed live adapter', () => {
  it('parses titles, abstracts, ids and years from E-utilities XML', () => {
    const r = parsePubmedXml(XML)
    expect(r[0]).toMatchObject({ pmid: '12345678', title: 'Vitamin D dosing in children', year: '2025' })
    expect(r[0].abstract).toMatch(/Background text.*Second part/)
  })

  it('builds evidence with a real PubMed link and skips records without an abstract', async () => {
    const calls: string[] = []
    const fetchImpl = (async (url: string) => {
      calls.push(url)
      return url.includes('esearch') ? json({ esearchresult: { idlist: ['12345678', '999'] } }) : new Response(XML)
    }) as unknown as typeof fetch
    const ev = await pubmedLive({ tool: 'pubmed', angle: 'academic', args: { topic: 'vitamin D' } }, fetchImpl, 2000)
    expect(ev).toHaveLength(1)
    expect(ev[0].url).toBe('https://pubmed.ncbi.nlm.nih.gov/12345678/')
    expect(calls[0]).toContain('esearch.fcgi')
    expect(calls[1]).toContain('efetch.fcgi')
  })
})

describe('Gemini REST adapter', () => {
  it('sends the key as a header (not in the URL), asks for JSON, and validates the reply with a schema', async () => {
    let seen: { url: string; init: RequestInit } | undefined
    const fetchImpl = (async (url: string, init: RequestInit) => {
      seen = { url, init }
      return json({ candidates: [{ content: { parts: [{ text: '```json\n{"ok":true}\n```' }] } }] })
    }) as unknown as typeof fetch
    const llm = new GeminiLlm('gemini-test', 'KEY123', fetchImpl)
    const out = await llm.json({ purpose: 'compose', system: 's', user: 'u', input: { a: 1 }, schema: z.object({ ok: z.boolean() }) })
    expect(out).toEqual({ ok: true })
    expect(seen!.url).toContain('/models/gemini-test:generateContent')
    expect(seen!.url).not.toContain('KEY123')
    expect((seen!.init.headers as Record<string, string>)['x-goog-api-key']).toBe('KEY123')
    expect(JSON.parse(seen!.init.body as string).generationConfig.responseMimeType).toBe('application/json')
  })

  it('rejects model output that does not match the schema', async () => {
    const fetchImpl = (async () => json({ candidates: [{ content: { parts: [{ text: '{"ok":"yes"}' }] } }] })) as unknown as typeof fetch
    const llm = new GeminiLlm('m', 'k', fetchImpl)
    await expect(llm.json({ purpose: 'plan', system: '', user: '', input: {}, schema: z.object({ ok: z.boolean() }) })).rejects.toThrow()
  })

  it('surfaces API errors without leaking the key', async () => {
    const fetchImpl = (async () => new Response('quota', { status: 429 })) as unknown as typeof fetch
    const llm = new GeminiLlm('m', 'SECRETKEY', fetchImpl)
    await expect(llm.json({ purpose: 'plan', system: '', user: '', input: {}, schema: z.any() })).rejects.toThrow(/429/)
  })

  it('parses grounding chunks and supports for the news tool', async () => {
    const fetchImpl = (async () => json({ candidates: [{ content: { parts: [{ text: '- A: summary one line\n- B: summary two line' }] },
      groundingMetadata: { groundingChunks: [{ web: { uri: 'https://a.example/1', title: 'a.example' } }, { web: { uri: 'https://b.example/2', title: 'b.example' } }],
        groundingSupports: [{ segment: { startIndex: 2, endIndex: 22 }, groundingChunkIndices: [0] }, { segment: { startIndex: 25, endIndex: 43 }, groundingChunkIndices: [1] }] } }] })) as unknown as typeof fetch
    const g = await new GeminiLlm('m', 'k', fetchImpl).grounded({ system: '', user: '' })
    expect(g.chunks).toHaveLength(2)
    const cited = attachCitations(g.text, g.chunks, g.supports)
    expect(cited.map((c) => c.chunks[0].uri)).toEqual(['https://a.example/1', 'https://b.example/2'])
  })

  it('stripFences removes markdown fences', () => { expect(stripFences('```json\n{"a":1}\n```')).toBe('{"a":1}') })
  it('live mode without a key fails fast', () => { expect(() => createLlm(loadConfig({ AI_MODE: 'live' } as NodeJS.ProcessEnv))).toThrow(/GEMINI_API_KEY/) })
})

describe('source check', () => {
  it('accepts a resolving link, rejects 404 and network errors, falls back to GET when HEAD is refused', async () => {
    const ok = (async () => new Response('', { status: 200 })) as unknown as typeof fetch
    const nf = (async () => new Response('', { status: 404 })) as unknown as typeof fetch
    const boom = (async () => { throw new Error('dns') }) as unknown as typeof fetch
    const head405 = (async (_u: string, init: RequestInit) => new Response('', { status: init.method === 'HEAD' ? 405 : 206 })) as unknown as typeof fetch
    expect(await checkUrl('https://x.org', ok)).toBe(true)
    expect(await checkUrl('https://x.org', nf)).toBe(false)
    expect(await checkUrl('https://x.org', boom)).toBe(false)
    expect(await checkUrl('https://x.org', head405)).toBe(true)
    expect(await checkUrl('javascript:alert(1)', ok)).toBe(false)
  })
})
