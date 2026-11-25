// Prezo AI service. Stateless: no database, no sessions. Context pack in, cards out.
import Fastify, { type FastifyInstance, type FastifyRequest } from 'fastify'
import { pathToFileURL } from 'node:url'
import { z } from 'zod'
import { buildCard } from './agent/agent.js'
import { checkUrl } from './agent/sourceCheck.js'
import { createTools } from './agent/tools.js'
import { Card, ContextPack, JudgeOut, JudgeRequest, SignalsRequest, SpeechRequest, VoiceOut, VoiceRequest, type GenerateResponse, type VoiceResponse } from './contract.js'
import { JUDGE_SYSTEM, VOICE_SYSTEM } from './prompts/index.js'
import { loadConfig, loadDotEnv, type Config } from './config.js'
import { GeminiLlm, VertexLlm } from './llm/gemini.js'
import { createTokenProvider } from './llm/googleAuth.js'
import { MockLlm } from './llm/mock.js'
import type { Llm } from './llm/types.js'
import { extractSignals } from './signals/extract.js'
import { LiveTokenError, mintLiveToken } from './liveToken.js'

type FetchLike = typeof fetch

export function createLlm(config: Config, fetchImpl: FetchLike = fetch): Llm {
  if (config.mode === 'live') {
    if (config.backend === 'vertex') {
      if (!config.gcpProject) throw new Error('GEMINI_BACKEND=vertex needs GOOGLE_CLOUD_PROJECT')
      return new VertexLlm(config.geminiModel, config.gcpProject, config.gcpLocation, createTokenProvider({ fetchImpl }), fetchImpl, 45000, config.ttsLocation)
    }
    if (!config.geminiApiKey) throw new Error('AI_MODE=live needs GEMINI_API_KEY (or GEMINI_BACKEND=vertex)')
    return new GeminiLlm(config.geminiModel, config.geminiApiKey, fetchImpl)
  }
  return new MockLlm()
}

async function pool<T, R>(items: T[], size: number, fn: (x: T) => Promise<R>): Promise<R[]> {
  const out: R[] = new Array(items.length)
  let next = 0
  await Promise.all(Array.from({ length: Math.min(size, items.length) }, async () => {
    while (next < items.length) { const i = next++; out[i] = await fn(items[i]) }
  }))
  return out
}

const withTimeout = <T>(p: Promise<T>, ms: number): Promise<T> =>
  Promise.race([p, new Promise<T>((_, rej) => setTimeout(() => rej(new Error('card timeout')), ms))])

const problem = (status: number, code: string, message: string, issues?: unknown) => ({ status, body: { error: { code, message, issues } } })

export function buildServer(config: Config, opts: { llm?: Llm; fetchImpl?: FetchLike } = {}): FastifyInstance {
  const app = Fastify({ logger: process.env.NODE_ENV === 'test' ? false : { level: 'info' }, bodyLimit: 256 * 1024 })
  const fetchImpl = opts.fetchImpl ?? fetch
  const llm = opts.llm ?? createLlm(config, fetchImpl)
  const tools = createTools(config, llm, fetchImpl)

  // Optional shared-secret auth. In production prefer Cloud Run IAM (service-to-service identity tokens).
  app.addHook('onRequest', async (req: FastifyRequest, reply) => {
    if (req.url === '/health' || !config.token) return
    if (req.headers.authorization !== `Bearer ${config.token}`) {
      const p = problem(401, 'unauthorized', 'Missing or wrong bearer token')
      return reply.code(p.status).send(p.body)
    }
  })

  app.get('/health', async () => ({ status: 'ok', service: 'prezo-ai', version: config.version, mode: config.mode, model: llm.model }))

  app.get('/v1/schema', async () => ({
    context_pack: z.toJSONSchema(ContextPack),
    card: z.toJSONSchema(Card),
    signals_request: z.toJSONSchema(SignalsRequest),
  }))

  app.post('/v1/cards:generate', async (req, reply) => {
    const parsed = ContextPack.safeParse(req.body)
    if (!parsed.success) { const p = problem(400, 'invalid_context_pack', 'Context pack failed validation', parsed.error.issues); return reply.code(p.status).send(p.body) }
    const pack = parsed.data
    const t0 = Date.now()
    const deps = { llm, tools, config, checkUrl: (u: string) => checkUrl(u, fetchImpl) }
    const results = await pool(pack.doctors, 3, async (doctor) => {
      try { return { doctor, r: await withTimeout(buildCard(pack, doctor, deps), config.cardTimeoutMs) } }
      catch (e) { return { doctor, r: { ok: false as const, reason: `error: ${String((e as Error).message).slice(0, 100)}` } } }
    })
    const res: GenerateResponse = {
      cards: results.flatMap((x) => (x.r.ok ? [x.r.card] : [])),
      failures: results.flatMap((x) => (x.r.ok ? [] : [{ doctor_id: x.doctor.doctor_id, reason: x.r.reason }])),
      meta: { mode: config.mode, model: llm.model, duration_ms: Date.now() - t0 },
    }
    return res
  })

  app.post('/v1/signals:extract', async (req, reply) => {
    const parsed = SignalsRequest.safeParse(req.body)
    if (!parsed.success) { const p = problem(400, 'invalid_request', 'Request failed validation', parsed.error.issues); return reply.code(p.status).send(p.body) }
    try { return await extractSignals(parsed.data, llm, config.mode) }
    catch (e) { const p = problem(502, 'model_error', String((e as Error).message).slice(0, 120)); return reply.code(p.status).send(p.body) }
  })

  // An independent reader scores each angle of a finished card against the doctor. Used by the evaluation, not by the app.
  app.post('/v1/relevance:judge', async (req, reply) => {
    const parsed = JudgeRequest.safeParse(req.body)
    if (!parsed.success) { const p = problem(400, 'invalid_request', 'Request failed validation', parsed.error.issues); return reply.code(p.status).send(p.body) }
    try {
      return await llm.json({ purpose: 'judge', system: JUDGE_SYSTEM, user: 'Score each item for this doctor.', input: parsed.data, schema: JudgeOut })
    } catch (e) { const p = problem(502, 'model_error', String((e as Error).message).slice(0, 160)); return reply.code(p.status).send(p.body) }
  })

  app.post('/v1/speech:generate', async (req, reply) => {
    const parsed = SpeechRequest.safeParse(req.body)
    if (!parsed.success) { const p = problem(400, 'invalid_request', 'Request failed validation', parsed.error.issues); return reply.code(p.status).send(p.body) }
    if (!llm.speech) { const p = problem(501, 'not_supported', 'This model cannot speak'); return reply.code(p.status).send(p.body) }
    try {
      const out = await llm.speech({ text: parsed.data.text, model: config.ttsModel, voice: config.ttsVoice })
      return { ...out, mime: 'audio/wav', meta: { mode: config.mode, model: config.ttsModel } }
    } catch (e) { const p = problem(502, 'model_error', String((e as Error).message).slice(0, 200)); return reply.code(p.status).send(p.body) }
  })

  // Live voice: hand the rep's browser a single-use token. Gemini Live then runs browser to Google, with no key in the browser.
  app.post('/v1/live:token', async (_req, reply) => {
    try { return await mintLiveToken(config, fetchImpl) }
    catch (e) {
      const err = e as Error
      const p = e instanceof LiveTokenError ? problem(e.status, e.code, err.message) : problem(502, 'model_error', String(err.message).slice(0, 160))
      return reply.code(p.status).send(p.body)
    }
  })

  app.post('/v1/voice:extract', { bodyLimit: 8 * 1024 * 1024 }, async (req, reply) => {
    const parsed = VoiceRequest.safeParse(req.body)
    if (!parsed.success) { const p = problem(400, 'invalid_request', 'Request failed validation', parsed.error.issues); return reply.code(p.status).send(p.body) }
    if (!llm.audioJson) { const p = problem(501, 'not_supported', 'This model cannot listen to audio'); return reply.code(p.status).send(p.body) }
    const v = parsed.data
    try {
      const out = await llm.audioJson({
        system: VOICE_SYSTEM,
        user: `Rep's usual language: ${v.language ?? 'unknown'}.\nPRODUCTS: ${JSON.stringify(v.products)}\nListen to the voice note and fill in the visit.`,
        audio: { mime: v.mime, base64: v.audio_base64 }, schema: VoiceOut,
      })
      const res: VoiceResponse = { ...out, meta: { mode: config.mode, model: llm.model } }
      return res
    } catch (e) { const p = problem(502, 'model_error', String((e as Error).message).slice(0, 160)); return reply.code(p.status).send(p.body) }
  })

  return app
}

// Run directly: node dist/server.js  or  tsx src/server.ts
if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  loadDotEnv()
  const config = loadConfig()
  const app = buildServer(config)
  app.listen({ port: config.port, host: config.host }).then(() => {
    app.log.info(`Prezo AI service on :${config.port} (mode=${config.mode})`)
  }).catch((e: NodeJS.ErrnoException) => {
    if (e.code === 'EADDRINUSE') {
      console.error(`\nPort ${config.port} is already in use. A Prezo AI service is probably already running.\n` +
        `  Check:  http://localhost:${config.port}/health  (if it answers, you can leave it running)\n` +
        `  Or stop it (Windows):  netstat -ano | findstr :${config.port}   then   taskkill /PID <number> /F\n` +
        `  Or use another port:   set PORT=8788   (and set PREZO_AI_URL to match in .env.local)\n`)
    } else { app.log.error(e) }
    process.exit(1)
  })
}
