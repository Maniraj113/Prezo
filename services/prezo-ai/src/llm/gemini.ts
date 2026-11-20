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

export class GeminiLlm implements Llm {
  readonly name = 'gemini'
  constructor(
    readonly model: string,
    private readonly apiKey: string,
    private readonly fetchImpl: FetchLike = fetch,
    private readonly timeoutMs = 20000,
  ) {}

  private async call(body: unknown): Promise<GeminiResponse> {
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(this.model)}:generateContent`
    const res = await this.fetchImpl(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-goog-api-key': this.apiKey },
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
