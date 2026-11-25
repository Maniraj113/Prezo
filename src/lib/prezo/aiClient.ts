// The only place the host talks to the Prezo AI service. Plain HTTP + JSON, so the service can live anywhere.
import { prezoConfig } from './config'
import type { ContextPack, ServiceCard, SignalOut } from './types'

export class AiServiceError extends Error {
  constructor(message: string, readonly status?: number) { super(message); this.name = 'AiServiceError' }
}

export interface GenerateResult {
  cards: ServiceCard[]
  failures: { doctor_id: string; reason: string }[]
  meta: { mode: 'mock' | 'live'; model: string; duration_ms: number }
}

async function call<T>(path: string, init: RequestInit = {}, fetchImpl: typeof fetch = fetch): Promise<T> {
  const token = prezoConfig.aiToken()
  let res: Response
  try {
    res = await fetchImpl(`${prezoConfig.aiUrl()}${path}`, {
      ...init,
      headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}), ...(init.headers ?? {}) },
      signal: AbortSignal.timeout(prezoConfig.aiTimeoutMs()),
      cache: 'no-store',
    })
  } catch (e) {
    throw new AiServiceError(`AI service unreachable at ${prezoConfig.aiUrl()}: ${(e as Error).message}`)
  }
  if (!res.ok) {
    const detail = await res.text().catch(() => '')
    let msg = ''
    try { msg = (JSON.parse(detail) as { error?: { message?: string } }).error?.message ?? '' } catch { /* not JSON */ }
    throw new AiServiceError(`AI service returned ${res.status}${msg ? `: ${msg}` : ''}`, res.status)
  }
  return (await res.json()) as T
}

export async function generateCards(pack: ContextPack, f?: typeof fetch): Promise<GenerateResult> {
  const r = await call<GenerateResult>('/v1/cards:generate', { method: 'POST', body: JSON.stringify(pack) }, f)
  // Real content only: a service in demo mode (or returning sample items) must never reach a rep.
  if (r.meta?.mode !== 'live' || r.cards.some((c) => c.angles.some((a) => a.sample))) {
    throw new AiServiceError('The AI service is in demo mode. Point PREZO_AI_URL at a service running AI_MODE=live.')
  }
  return r
}

export async function extractSignals(note: string, language?: string, f?: typeof fetch): Promise<SignalOut[]> {
  const r = await call<{ signals: SignalOut[]; meta?: { mode?: string } }>('/v1/signals:extract', { method: 'POST', body: JSON.stringify({ note, language }) }, f)
  // A demo-mode service guesses with simple word matching. Real facts about a doctor only come from the live model.
  if (r.meta?.mode && r.meta.mode !== 'live') throw new AiServiceError('The AI service is in demo mode, so it cannot read notes.')
  return r.signals
}

export async function aiHealth(f?: typeof fetch): Promise<{ status: string; mode: string; model: string } | null> {
  try { return await call('/health', {}, f) } catch { return null }
}

export interface VoiceVisit {
  transcript: string; note: string; products_pushed: string[]
  response: 'interested' | 'neutral' | 'resistant' | null
  promise: string | null; next_action: string | null; follow_up_days: number | null
  signals: SignalOut[]
  meta: { mode: 'mock' | 'live'; model: string }
}

/** Sends a voice note to the AI service and returns the visit it filled in. Real transcription only: a demo-mode service is refused. */
export async function extractVoice(body: { audio_base64: string; mime: string; language?: string; products: string[] }, f?: typeof fetch): Promise<VoiceVisit> {
  const r = await call<VoiceVisit>('/v1/voice:extract', { method: 'POST', body: JSON.stringify(body) }, f)
  if (r.meta?.mode !== 'live') throw new AiServiceError('The AI service is in demo mode, so it cannot transcribe real speech.')
  return r
}

/** Text to speech by the AI service (Gemini). Returns a WAV (base64). */
export async function extractSpeech(body: { text: string; language?: string }, f?: typeof fetch): Promise<{ wav_base64: string; mime: string }> {
  return call<{ wav_base64: string; mime: string }>('/v1/speech:generate', { method: 'POST', body: JSON.stringify(body) }, f)
}

export interface LiveToken { token: string; model: string; expires_at: string; start_by: string; meta: { mode: 'mock' | 'live'; model: string } }

/** A single-use token so the rep's browser can talk to Gemini Live directly. The AI service holds the API key; the browser never sees it. */
export async function createLiveToken(f?: typeof fetch): Promise<LiveToken> {
  const r = await call<LiveToken>('/v1/live:token', { method: 'POST', body: '{}' }, f)
  if (r.meta?.mode !== 'live' || !r.token) throw new AiServiceError('The AI service is in demo mode, so live voice is not available.')
  return r
}
