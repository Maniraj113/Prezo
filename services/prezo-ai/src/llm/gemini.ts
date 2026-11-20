// Gemini through the public REST API (Google AI Studio key). Model id comes from config.
// Not exercised in the offline test run: it needs a real key and network. See README "Live mode".
import type { z } from 'zod'
import type { GroundedResult, Llm, Purpose } from './types.js'

type FetchLike = typeof fetch

interface GeminiPart { text?: string }
interface GeminiResponse {
  candidates?: {
    content?: { parts?: GeminiPart[] }
    groundingMetadata?: {
      groundingChunks?: { web?: { uri?: string; title?: string } }[]
      groundingSupports?: { segment?: { startIndex?: number; endIndex?: number }; groundingChunkIndices?: number[] }[]
    }
  }[]
}

export function stripFences(s: string): string {
  return s.trim().replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '')
}

async function getGcpToken(): Promise<string> {
  // 1. Check metadata service in Cloud Run / GCP VM
  try {
    const res = await fetch('http://metadata.google.internal/computeMetadata/v1/instance/service-accounts/default/token', {
      headers: { 'Metadata-Flavor': 'Google' },
      signal: AbortSignal.timeout(800)
    })
    if (res.ok) {
      const data = (await res.json()) as { access_token?: string }
      if (data.access_token) return data.access_token
    }
  } catch {}

  // 2. Local dev with gcloud CLI
  try {
    const { execSync } = await import('node:child_process')
    const token = execSync('gcloud auth print-access-token', { timeout: 4000 }).toString().trim()
    if (token) return token
  } catch {}

  throw new Error('No Google Cloud access token found for Vertex AI')
}

export class GeminiLlm implements Llm {
  readonly name = 'gemini'
  constructor(
    readonly model: string,
    private readonly apiKey: string,
    private readonly fetchImpl: FetchLike = fetch,
    private readonly timeoutMs = 20000,
    private readonly project = process.env.GOOGLE_CLOUD_PROJECT || process.env.GCP_PROJECT || 'meu-amor-prod-2026',
    private readonly location = process.env.VERTEX_LOCATION || 'us-central1',
  ) {}

  private async call(body: unknown): Promise<GeminiResponse> {
    const isVertex = this.apiKey.startsWith('ya29.') || !this.apiKey || process.env.VERTEX_AI === 'true'
    let url: string
    let headers: Record<string, string>

    if (isVertex) {
      const token = this.apiKey && this.apiKey.startsWith('ya29.') ? this.apiKey : await getGcpToken()
      url = `https://${this.location}-aiplatform.googleapis.com/v1/projects/${this.project}/locations/${this.location}/publishers/google/models/${encodeURIComponent(this.model)}:generateContent`
      headers = { 'Content-Type': 'application/json', 'Authorization': `Bearer ${token}` }
    } else {
      url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(this.model)}:generateContent`
      headers = { 'Content-Type': 'application/json', 'x-goog-api-key': this.apiKey }
    }

    const res = await this.fetchImpl(url, {
      method: 'POST',
      headers,
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(this.timeoutMs),
    })
    if (!res.ok) throw new Error(`gemini ${res.status}: ${(await res.text()).slice(0, 200)}`)
    return (await res.json()) as GeminiResponse
  }

  async json<T>(req: { purpose: Purpose; system: string; user: string; input: unknown; schema: z.ZodType<T> }): Promise<T> {
    const r = await this.call({
      systemInstruction: { parts: [{ text: req.system }] },
      contents: [{ role: 'user', parts: [{ text: `${req.user}\n\nINPUT:\n${JSON.stringify(req.input)}` }] }],
      generationConfig: { temperature: 0.4, responseMimeType: 'application/json' },
    })
    const text = (r.candidates?.[0]?.content?.parts ?? []).map((p) => p.text ?? '').join('')
    return req.schema.parse(JSON.parse(stripFences(text)))
  }

  async grounded(req: { system: string; user: string }): Promise<GroundedResult> {
    const r = await this.call({
      systemInstruction: { parts: [{ text: req.system }] },
      contents: [{ role: 'user', parts: [{ text: req.user }] }],
      tools: [{ google_search: {} }],
      generationConfig: { temperature: 0.2 },
    })
    const cand = r.candidates?.[0]
    const text = (cand?.content?.parts ?? []).map((p) => p.text ?? '').join('')
    const meta = cand?.groundingMetadata
    return {
      text,
      chunks: (meta?.groundingChunks ?? []).map((c) => ({ uri: c.web?.uri ?? '', title: c.web?.title ?? '' })).filter((c) => c.uri),
      supports: (meta?.groundingSupports ?? []).map((s) => ({
        start: s.segment?.startIndex ?? 0,
        end: s.segment?.endIndex ?? 0,
        chunkIndices: s.groundingChunkIndices ?? [],
      })),
    }
  }
}
