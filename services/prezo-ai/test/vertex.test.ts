// Vertex AI backend tested with stubbed network and stubbed sign-in. Nothing touches Google.
import { describe, expect, it } from 'vitest'
import { z } from 'zod'
import { VertexLlm } from '../src/llm/gemini.js'
import { createTokenProvider } from '../src/llm/googleAuth.js'
import { createLlm } from '../src/server.js'
import { loadConfig } from '../src/config.js'

const ok = (text: string) => new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text }] } }] }))

describe('Vertex AI backend', () => {
  it('calls the regional Vertex endpoint with a bearer token and never an API key', async () => {
    let seen: { url: string; init: RequestInit } | undefined
    const f = (async (url: string, init: RequestInit) => { seen = { url, init }; return ok('{"ok":true}') }) as unknown as typeof fetch
    const llm = new VertexLlm('gemini-2.5-flash', 'my-proj', 'us-central1', async () => 'TOKEN123', f)
    expect(await llm.json({ purpose: 'plan', system: 's', user: 'u', input: {}, schema: z.object({ ok: z.boolean() }) })).toEqual({ ok: true })
    expect(seen!.url).toBe('https://us-central1-aiplatform.googleapis.com/v1/projects/my-proj/locations/us-central1/publishers/google/models/gemini-2.5-flash:generateContent')
    const h = seen!.init.headers as Record<string, string>
    expect(h.Authorization).toBe('Bearer TOKEN123')
    expect(h['x-goog-api-key']).toBeUndefined()
  })

  it('uses the global host for the global location', async () => {
    let url = ''
    const f = (async (u: string) => { url = u; return ok('{}') }) as unknown as typeof fetch
    await new VertexLlm('m', 'p', 'global', async () => 't', f).json({ purpose: 'plan', system: '', user: '', input: {}, schema: z.any() })
    expect(url.startsWith('https://aiplatform.googleapis.com/v1/projects/p/locations/global/')).toBe(true)
  })

  it('grounded search uses the Vertex tool name and still parses citations', async () => {
    let body: { tools?: unknown[] } = {}
    const f = (async (_u: string, init: RequestInit) => { body = JSON.parse(String(init.body)); return new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text: 'x' }] }, groundingMetadata: { groundingChunks: [{ web: { uri: 'https://a.org/1', title: 'a.org' } }], groundingSupports: [] } }] })) }) as unknown as typeof fetch
    const g = await new VertexLlm('m', 'p', 'us-central1', async () => 't', f).grounded({ system: '', user: '' })
    expect(body.tools).toEqual([{ googleSearch: {} }])
    expect(g.chunks[0].uri).toBe('https://a.org/1')
  })

  it('createLlm: vertex needs a project', () => {
    expect(() => createLlm(loadConfig({ AI_MODE: 'live', GEMINI_BACKEND: 'vertex' } as NodeJS.ProcessEnv))).toThrow(/GOOGLE_CLOUD_PROJECT/)
    expect(createLlm(loadConfig({ AI_MODE: 'live', GEMINI_BACKEND: 'vertex', GOOGLE_CLOUD_PROJECT: 'p' } as NodeJS.ProcessEnv)).name).toBe('gemini')
  })
})

describe('Google sign-in token provider', () => {
  const off = (async () => { throw new Error('no metadata server') }) as unknown as typeof fetch
  it('uses GOOGLE_ACCESS_TOKEN when set', async () => {
    expect(await createTokenProvider({ env: { GOOGLE_ACCESS_TOKEN: 'abc' } as NodeJS.ProcessEnv, fetchImpl: off })()).toBe('abc')
  })
  it('uses the metadata server on Cloud Run and caches the token', async () => {
    let calls = 0
    const f = (async (u: string, init: RequestInit) => { calls++; expect(String(u)).toContain('metadata.google.internal'); expect((init.headers as Record<string, string>)['Metadata-Flavor']).toBe('Google'); return new Response(JSON.stringify({ access_token: 'meta-tok', expires_in: 3599 })) }) as unknown as typeof fetch
    const get = createTokenProvider({ env: {} as NodeJS.ProcessEnv, fetchImpl: f })
    expect(await get()).toBe('meta-tok'); expect(await get()).toBe('meta-tok'); expect(calls).toBe(1)
  })
  it('falls back to the local gcloud CLI', async () => {
    const run = async (cmd: string, args: string[]) => { expect(cmd).toBe('gcloud'); expect(args).toEqual(['auth', 'print-access-token']); return 'gcloud-tok\n' }
    expect(await createTokenProvider({ env: {} as NodeJS.ProcessEnv, fetchImpl: off, run })()).toBe('gcloud-tok')
  })
  it('explains what to do when there is no sign-in at all', async () => {
    const run = async () => { throw new Error('gcloud not found') }
    await expect(createTokenProvider({ env: {} as NodeJS.ProcessEnv, fetchImpl: off, run })()).rejects.toThrow(/gcloud auth login/)
  })
})
