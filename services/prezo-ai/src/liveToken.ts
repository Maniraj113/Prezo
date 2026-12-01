// Gemini Live ephemeral token. The browser gets a single-use token (never the API key) and connects to Gemini Live itself,
// so audio does not have to pass through this service. Only the Gemini Developer API (AI Studio key) issues these tokens.
import type { Config } from './config.js'
import { LiveTokenResponse } from './contract.js'

export class LiveTokenError extends Error {
  constructor(message: string, readonly status: number, readonly code: string) { super(message); this.name = 'LiveTokenError' }
}

const ENDPOINT = 'https://generativelanguage.googleapis.com/v1alpha/auth_tokens'
/** A visit conversation is short. 10 minutes is plenty and limits what a leaked token could do. */
export const SESSION_MINUTES = 10
/** The browser must open the conversation within this long of getting the token. */
export const START_WITHIN_SECONDS = 60

export async function mintLiveToken(config: Config, fetchImpl: typeof fetch = fetch, now: () => number = Date.now): Promise<LiveTokenResponse> {
  if (config.mode !== 'live') throw new LiveTokenError('Live voice needs AI_MODE=live.', 501, 'not_supported')
  // Live voice tokens come from the Gemini Developer API, so they need an AI Studio key even when cards and notes run on Vertex AI.
  // The key is used for nothing else in that case.
  if (!config.geminiApiKey) throw new LiveTokenError('Live voice needs GEMINI_API_KEY (an AI Studio key). It is needed even when the rest of the service runs on Vertex AI.', 501, 'not_supported')
  const t = now()
  const expireTime = new Date(t + SESSION_MINUTES * 60_000).toISOString()
  const newSessionExpireTime = new Date(t + START_WITHIN_SECONDS * 1000).toISOString()
  let res: Response
  try {
    res = await fetchImpl(ENDPOINT, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-goog-api-key': config.geminiApiKey },
      body: JSON.stringify({ uses: 1, expireTime, newSessionExpireTime }),
      signal: AbortSignal.timeout(15_000),
    })
  } catch (e) { throw new LiveTokenError(`Could not reach Google to create a voice token: ${(e as Error).message}`.slice(0, 160), 502, 'model_error') }
  if (!res.ok) {
    const detail = (await res.text().catch(() => '')).slice(0, 200)
    throw new LiveTokenError(`Google refused the voice token (HTTP ${res.status}). ${detail}`.trim(), 502, 'model_error')
  }
  const j = (await res.json().catch(() => null)) as { name?: string } | null
  if (!j?.name || !j.name.startsWith('auth_tokens/')) throw new LiveTokenError('Google returned no voice token.', 502, 'model_error')
  return { token: j.name, model: config.liveModel, expires_at: expireTime, start_by: newSessionExpireTime, meta: { mode: config.mode, model: config.liveModel } }
}
