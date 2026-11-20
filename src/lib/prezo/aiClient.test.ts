import { afterEach, describe, expect, it, vi } from 'vitest'
import { AiServiceError, aiHealth, extractSignals, generateCards } from './aiClient'
import type { ContextPack } from './types'

const pack = { viewer: { rep_id: 'r', language: 'en', strengths: [] }, date: '2026-11-20', doctors: [] } as ContextPack
const ok = (body: unknown) => (async () => new Response(JSON.stringify(body), { status: 200 })) as unknown as typeof fetch

afterEach(() => vi.unstubAllEnvs())

describe('AI service client', () => {
  it('posts the pack to the configured URL and returns the cards', async () => {
    vi.stubEnv('PREZO_AI_URL', 'http://ai.test:9000/')
    let seen = ''
    const f = (async (url: string) => { seen = url; return new Response(JSON.stringify({ cards: [], failures: [], meta: { mode: 'live' } })) }) as unknown as typeof fetch
    await generateCards(pack, f)
    expect(seen).toBe('http://ai.test:9000/v1/cards:generate')
  })

  it('sends a bearer token only when one is configured', async () => {
    vi.stubEnv('PREZO_AI_TOKEN', 'tok')
    let auth: string | undefined
    const f = (async (_u: string, init: RequestInit) => { auth = (init.headers as Record<string, string>).Authorization; return new Response('{"signals":[]}') }) as unknown as typeof fetch
    await extractSignals('note', 'en', f)
    expect(auth).toBe('Bearer tok')
    vi.stubEnv('PREZO_AI_TOKEN', '')
    await extractSignals('note', 'en', f)
    expect(auth).toBeUndefined()
  })

  it('turns an HTTP error into an AiServiceError with the status', async () => {
    const f = (async () => new Response('no', { status: 502 })) as unknown as typeof fetch
    await expect(generateCards(pack, f)).rejects.toMatchObject({ name: 'AiServiceError', status: 502 })
  })

  it('turns a network failure into a clear "unreachable" error', async () => {
    const f = (async () => { throw new Error('ECONNREFUSED') }) as unknown as typeof fetch
    await expect(generateCards(pack, f)).rejects.toThrow(/unreachable/)
    await expect(generateCards(pack, f)).rejects.toBeInstanceOf(AiServiceError)
  })

  it('health returns null instead of throwing when the service is down', async () => {
    expect(await aiHealth((async () => { throw new Error('x') }) as unknown as typeof fetch)).toBeNull()
    expect(await aiHealth(ok({ status: 'ok', mode: 'mock', model: 'm' }))).toMatchObject({ mode: 'mock' })
  })
})
