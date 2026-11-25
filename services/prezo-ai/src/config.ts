// Runtime configuration. Everything that may change between environments lives here, not in code.
import { existsSync, readFileSync } from 'node:fs'

export type AiMode = 'mock' | 'live'

export interface Config {
  port: number
  host: string
  mode: AiMode
  token: string
  geminiApiKey: string
  geminiModel: string
  ttsModel: string
  /** Gemini Live (voice to voice) model. Confirm the exact name in Google AI Studio: run `npm run prezo:live:check`. */
  liveModel: string
  ttsVoice: string
  ttsLocation: string
  /** aistudio = Google AI Studio API key. vertex = Vertex AI with your Google sign-in (Cloud credits pay). */
  backend: 'aistudio' | 'vertex'
  gcpProject: string
  gcpLocation: string
  maxToolCalls: number
  /** 'lite' (default): cheap. No per-doctor research search, shared daily searches. 'full': research each doctor with Google Search. */
  prepMode: 'lite' | 'full'
  /** How long a shared search result is reused, in minutes. */
  searchCacheMinutes: number
  toolTimeoutMs: number
  cardTimeoutMs: number
  sourceCheck: boolean
  version: string
}

/** Tiny .env reader so local runs need no extra dependency. Existing environment variables win. */
export function loadDotEnv(path = '.env', env: NodeJS.ProcessEnv = process.env): void {
  if (!existsSync(path)) return
  for (const line of readFileSync(path, 'utf8').split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)\s*$/)
    if (!m || line.trim().startsWith('#')) continue
    const value = m[2].replace(/^['"]|['"]$/g, '')
    if (env[m[1]] === undefined || env[m[1]] === '') env[m[1]] = value
  }
}

const num = (v: string | undefined, d: number) => {
  const n = Number(v)
  return Number.isFinite(n) && n > 0 ? n : d
}

export function loadConfig(env: NodeJS.ProcessEnv = process.env): Config {
  const mode: AiMode = env.AI_MODE === 'live' ? 'live' : 'mock'
  return {
    port: num(env.PORT, 8787),
    host: env.HOST || '0.0.0.0',
    mode,
    token: env.AI_SERVICE_TOKEN || '',
    geminiApiKey: env.GEMINI_API_KEY || '',
    geminiModel: env.GEMINI_MODEL || 'gemini-2.5-flash',
    liveModel: env.GEMINI_LIVE_MODEL || 'gemini-3.1-flash-live-preview',
    ttsModel: env.GEMINI_TTS_MODEL || 'gemini-2.5-flash-preview-tts',
    ttsVoice: env.GEMINI_TTS_VOICE || 'Kore',
    ttsLocation: env.GEMINI_TTS_LOCATION || 'us-central1',
    backend: env.GEMINI_BACKEND === 'vertex' ? 'vertex' : 'aistudio',
    gcpProject: env.GOOGLE_CLOUD_PROJECT || '',
    gcpLocation: env.GOOGLE_CLOUD_LOCATION || 'global',
    maxToolCalls: num(env.MAX_TOOL_CALLS, 8),
    prepMode: env.PREP_MODE === 'full' ? 'full' : 'lite',
    searchCacheMinutes: num(env.SEARCH_CACHE_MINUTES, 720),
    toolTimeoutMs: num(env.TOOL_TIMEOUT_MS, 30000),
    cardTimeoutMs: num(env.CARD_TIMEOUT_MS, 120000),
    sourceCheck: env.SOURCE_CHECK ? env.SOURCE_CHECK === 'true' : mode === 'live',
    version: '0.1.0',
  }
}
