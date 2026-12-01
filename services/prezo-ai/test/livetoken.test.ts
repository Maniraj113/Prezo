import { describe, expect, it } from 'vitest'
import { loadConfig } from '../src/config.js'
import { mintLiveToken, SESSION_MINUTES } from '../src/liveToken.js'
import { buildServer } from '../src/server.js'

const live = (extra: Record<string, string> = {}) => loadConfig({ AI_MODE: 'live', GEMINI_API_KEY: 'test-key', ...extra } as NodeJS.ProcessEnv)

describe('live voice token', () => {
  it('asks Google for a single-use token with a short life and returns it with the model', async () => {
    let url = '', headers: Record<string, string> = {}, body: Record<string, unknown> = {}
    const f = (async (u: string, init: RequestInit) => {
      url = u; headers = init.headers as Record<string, string>; body = JSON.parse(String(init.body))
      return new Response(JSON.stringify({ name: 'auth_tokens/abc123' }))
    }) as unknown as typeof fetch
    const t0 = Date.parse('2026-11-25T10:00:00Z')
    const r = await mintLiveToken(live({ GEMINI_LIVE_MODEL: 'live-model-x' }), f, () => t0)
    expect(url).toBe('https://generativelanguage.googleapis.com/v1alpha/auth_tokens')
    expect(headers['x-goog-api-key']).toBe('test-key')
    expect(body.uses).toBe(1)
    expect(body.expireTime).toBe(new Date(t0 + SESSION_MINUTES * 60_000).toISOString())
    expect(body.newSessionExpireTime).toBe('2026-11-25T10:01:00.000Z')
    expect(r).toMatchObject({ token: 'auth_tokens/abc123', model: 'live-model-x' })
    expect(JSON.stringify(r)).not.toContain('test-key')
  })

  it('refuses demo mode and a missing key with a clear message', async () => {
    const never = (async () => { throw new Error('must not call Google') }) as unknown as typeof fetch
    await expect(mintLiveToken(loadConfig({ AI_MODE: 'mock' } as NodeJS.ProcessEnv), never)).rejects.toMatchObject({ status: 501 })
    await expect(mintLiveToken(loadConfig({ AI_MODE: 'live' } as NodeJS.ProcessEnv), never)).rejects.toThrow(/GEMINI_API_KEY/)
    // Vertex without a key cannot make a live token either, and the message says why.
    await expect(mintLiveToken(loadConfig({ AI_MODE: 'live', GEMINI_BACKEND: 'vertex', GOOGLE_CLOUD_PROJECT: 'p' } as NodeJS.ProcessEnv), never)).rejects.toThrow(/even when the rest of the service runs on Vertex/)
  })

  it('still makes a live token when cards and notes run on Vertex, as the deployed service does, if a key is set', async () => {
    const f = (async () => new Response(JSON.stringify({ name: 'auth_tokens/v1' }))) as unknown as typeof fetch
    const r = await mintLiveToken(live({ GEMINI_BACKEND: 'vertex', GOOGLE_CLOUD_PROJECT: 'p' }), f)
    expect(r.token).toBe('auth_tokens/v1')
  })

  it('is guarded by the service token like every other route: no bearer, no live token', async () => {
    const ok = (async () => new Response(JSON.stringify({ name: 'auth_tokens/zzz' }))) as unknown as typeof fetch
    const app = buildServer(live({ AI_SERVICE_TOKEN: 'secret' }), { fetchImpl: ok })
    expect((await app.inject({ method: 'POST', url: '/v1/live:token' })).statusCode).toBe(401)
    expect((await app.inject({ method: 'POST', url: '/v1/live:token', headers: { authorization: 'Bearer secret' } })).statusCode).toBe(200)
  })

  it('reports a Google error and a reply without a token', async () => {
    const bad = (async () => new Response('quota', { status: 429 })) as unknown as typeof fetch
    await expect(mintLiveToken(live(), bad)).rejects.toThrow(/429/)
    const empty = (async () => new Response('{}')) as unknown as typeof fetch
    await expect(mintLiveToken(live(), empty)).rejects.toThrow(/no voice token/)
  })

  it('the endpoint returns the token, and a 501 problem in demo mode', async () => {
    const ok = (async () => new Response(JSON.stringify({ name: 'auth_tokens/zzz' }))) as unknown as typeof fetch
    const app = buildServer(live(), { fetchImpl: ok, llm: undefined })
    const r = await app.inject({ method: 'POST', url: '/v1/live:token' })
    expect(r.statusCode).toBe(200)
    expect(r.json().token).toBe('auth_tokens/zzz')
    const mock = buildServer(loadConfig({ AI_MODE: 'mock' } as NodeJS.ProcessEnv))
    const m = await mock.inject({ method: 'POST', url: '/v1/live:token' })
    expect(m.statusCode).toBe(501)
    expect(m.json().error.code).toBe('not_supported')
  })
})
