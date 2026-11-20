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
  if (!res.ok) throw new AiServiceError(`AI service returned ${res.status}`, res.status)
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
  const r = await call<{ signals: SignalOut[] }>('/v1/signals:extract', { method: 'POST', body: JSON.stringify({ note, language }) }, f)
  return r.signals
}

export async function aiHealth(f?: typeof fetch): Promise<{ status: string; mode: string; model: string } | null> {
  try { return await call('/health', {}, f) } catch { return null }
}
