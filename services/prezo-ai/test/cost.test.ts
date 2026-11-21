import { describe, expect, it, vi } from 'vitest'
import { buildCard, makeDefaultPlan } from '../src/agent/agent.js'
import { fallbackBrief } from '../src/agent/research.js'
import { cacheKey, createTools } from '../src/agent/tools.js'
import { loadConfig } from '../src/config.js'
import { VertexLlm } from '../src/llm/gemini.js'
import { MockLlm } from '../src/llm/mock.js'
import { doctor, pack } from './helpers.js'

const live = (extra: Record<string, string> = {}) => loadConfig({ AI_MODE: 'live', GEMINI_BACKEND: 'vertex', GOOGLE_CLOUD_PROJECT: 'p', ...extra } as NodeJS.ProcessEnv)

describe('low-cost defaults', () => {
  it('uses Gemini 2.5 Flash and lite prep mode unless told otherwise', () => {
    expect(live().geminiModel).toBe('gemini-2.5-flash')
    expect(live().prepMode).toBe('lite')
    expect(live({ PREP_MODE: 'full' }).prepMode).toBe('full')
  })

  it('lite mode plans no Google Search paper search (PubMed is free) and no research call', async () => {
    const d = doctor({ open_signals: [] })
    const lite = makeDefaultPlan(['academic', 'news'], d, '2026-11-21', [], fallbackBrief(d), true)
    expect(lite.some((c) => c.tool === 'scholar')).toBe(false)
    expect(lite.some((c) => c.tool === 'pubmed')).toBe(true)
    const full = makeDefaultPlan(['academic', 'news'], d, '2026-11-21', [], fallbackBrief(d), false)
    expect(full.some((c) => c.tool === 'scholar')).toBe(true)
  })

  it('lite mode builds a card without the model ever being asked to research the doctor', async () => {
    class Spy extends MockLlm { grounded = vi.fn(async () => ({ text: '', chunks: [], supports: [] })) }
    const llm = new Spy(); const config = loadConfig({ AI_MODE: 'mock' } as NodeJS.ProcessEnv); const p = pack()
    const r = await buildCard(p, p.doctors[0], { llm, config, tools: createTools(config, llm) })
    expect(r.ok).toBe(true)
    expect(llm.grounded).not.toHaveBeenCalled()
  })

  it('Gemini 2.5 gets a thinking budget of 0, newer models get a level', async () => {
    const bodies: Record<string, unknown>[] = []
    const f = (async (_u: string, init: RequestInit) => { bodies.push(JSON.parse(String(init.body))); return new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text: '{}' }] } }] })) }) as unknown as typeof fetch
    await new VertexLlm('gemini-2.5-flash', 'p', 'global', async () => 't', f).json({ purpose: 'signals', system: 's', user: 'u', input: {}, schema: { parse: (x: unknown) => x } as never })
    await new VertexLlm('gemini-3.8-flash', 'p', 'global', async () => 't', f).json({ purpose: 'signals', system: 's', user: 'u', input: {}, schema: { parse: (x: unknown) => x } as never })
    expect((bodies[0].generationConfig as { thinkingConfig: unknown }).thinkingConfig).toEqual({ thinkingBudget: 0 })
    expect((bodies[1].generationConfig as { thinkingConfig: unknown }).thinkingConfig).toEqual({ thinkingLevel: 'low' })
  })
})

describe('shared searches', () => {
  it('two doctors of the same specialty and city share one specialist-news search per day', async () => {
    let searches = 0
    class Counting extends MockLlm { grounded = async () => { searches++; return { text: 'A headline here || fact one; fact two; fact three || 2026-11-20', chunks: [{ uri: 'https://example.org/a', title: 'Example' }], supports: [{ start: 0, end: 70, chunkIndices: [0] }] } } }
    const llm = new Counting(); const config = live(); const fetchOk = (async () => new Response('', { status: 200 })) as unknown as typeof fetch
    const tools = createTools(config, llm, fetchOk)
    const call = (angle: 'news' | 'personal') => ({ tool: 'news' as const, angle, args: { kind: 'specialist', query: 'Paediatrics news India this week', date: '2026-11-21', specialty: 'Paediatrics' } })
    const a = await tools.run(call('news'))
    const b = await tools.run(call('news'))
    expect(searches).toBe(1)
    expect(a.length).toBeGreaterThan(0)
    expect(b[0].title).toBe(a[0].title)
  })

  it('a different day or query is a different search, and per-doctor calls are never shared', () => {
    const base = { tool: 'news' as const, angle: 'news' as const, args: { kind: 'specialist', query: 'q', date: 'd1' } }
    expect(cacheKey(base)).not.toBe(cacheKey({ ...base, args: { ...base.args, date: 'd2' } }))
    expect(cacheKey({ tool: 'official', angle: 'moment', args: { signal: 'new_clinic' } })).toBeNull()
  })

  it('a failed search is not kept, so the next doctor retries it', async () => {
    let n = 0
    class Flaky extends MockLlm { grounded = async () => { n++; if (n === 1) throw new Error('boom'); return { text: '', chunks: [], supports: [] } } }
    const tools = createTools(live(), new Flaky(), (async () => new Response('')) as unknown as typeof fetch)
    const call = { tool: 'news' as const, angle: 'news' as const, args: { kind: 'specialist', query: 'q', date: 'd' } }
    await expect(tools.run(call)).rejects.toThrow()
    await expect(tools.run(call)).resolves.toEqual([])
    expect(n).toBe(2)
  })
})
