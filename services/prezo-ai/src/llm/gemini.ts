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

/** Gemini returns raw 16-bit mono PCM. Browsers need a WAV header to play it. */
export function pcmToWavBase64(pcmBase64: string, rate: number): string {
  const pcm = Buffer.from(pcmBase64, 'base64')
  const h = Buffer.alloc(44)
  h.write('RIFF', 0); h.writeUInt32LE(36 + pcm.length, 4); h.write('WAVE', 8); h.write('fmt ', 12)
  h.writeUInt32LE(16, 16); h.writeUInt16LE(1, 20); h.writeUInt16LE(1, 22); h.writeUInt32LE(rate, 24); h.writeUInt32LE(rate * 2, 28)
  h.writeUInt16LE(2, 32); h.writeUInt16LE(16, 34); h.write('data', 36); h.writeUInt32LE(pcm.length, 40)
  return Buffer.concat([h, pcm]).toString('base64')
}

export class GeminiLlm implements Llm {
  readonly name = 'gemini'
  constructor(
    readonly model: string,
    private readonly apiKey: string,
    private readonly fetchImpl: FetchLike = fetch,
    private readonly timeoutMs = 45000,
  ) {}

  /** Where to send the request and how to sign it. Google AI Studio by default; Vertex AI overrides this. */
  protected async target(model: string = this.model, _speech = false): Promise<{ url: string; headers: Record<string, string> }> {
    return {
      url: `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`,
      headers: { 'x-goog-api-key': this.apiKey },
    }
  }

  protected searchTool(): Record<string, unknown> { return { google_search: {} } }

  private async post(body: unknown, model?: string, speech = false): Promise<Response> {
    const t = await this.target(model, speech)
    return this.fetchImpl(t.url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...t.headers },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(this.timeoutMs),
    })
  }

  /** Gemini 3 models think before answering, which is slow. Low thinking is enough for lookup and writing. */
  private withThinking(body: Record<string, unknown>): Record<string, unknown> {
    const level = process.env.GEMINI_THINKING ?? 'low'
    if (level === 'off' || level === 'default') return body
    const gc = (body.generationConfig ?? {}) as Record<string, unknown>
    // Gemini 2.5 Flash takes a token budget (0 turns thinking off, the cheapest). Newer models take a level.
    const cfg = /2\.5/.test(this.model) ? { thinkingBudget: level === 'off' || level === 'low' ? 0 : -1 } : { thinkingLevel: level }
    return { ...body, generationConfig: { ...gc, thinkingConfig: cfg } }
  }

  private async call(body: Record<string, unknown>, label = 'call'): Promise<GeminiResponse> {
    const t0 = Date.now()
    let res = await this.post(this.withThinking(body))
    if (res.status === 400) {
      const msg = await res.text()
      if (!/think/i.test(msg)) throw new Error(`gemini 400: ${msg.slice(0, 200)}`)
      res = await this.post(body) // this model does not accept the thinking setting
    }
    console.log(`[timing] gemini ${label} ${res.status} ${Date.now() - t0}ms`)
    if (!res.ok) throw new Error(`gemini ${res.status}: ${(await res.text()).slice(0, 200)}`)
    return (await res.json()) as GeminiResponse
  }

  async json<T>(req: { purpose: Purpose; system: string; user: string; input: unknown; schema: z.ZodType<T> }): Promise<T> {
    const r = await this.call({
      systemInstruction: { parts: [{ text: req.system }] },
      contents: [{ role: 'user', parts: [{ text: `${req.user}\n\nINPUT:\n${JSON.stringify(req.input)}` }] }],
      generationConfig: { temperature: 0.4, responseMimeType: 'application/json' },
    }, req.purpose)
    const text = (r.candidates?.[0]?.content?.parts ?? []).map((p) => p.text ?? '').join('')
    return req.schema.parse(JSON.parse(stripFences(text)))
  }

  /** Text to speech. Returns a playable WAV (base64). */
  async speech(req: { text: string; model: string; voice: string }): Promise<{ wav_base64: string }> {
    const t0 = Date.now()
    const res = await this.post({
      contents: [{ role: 'user', parts: [{ text: req.text }] }],
      generationConfig: { responseModalities: ['AUDIO'], speechConfig: { voiceConfig: { prebuiltVoiceConfig: { voiceName: req.voice } } } },
    }, req.model, true)
    console.log(`[timing] gemini speech ${res.status} ${Date.now() - t0}ms`)
    if (!res.ok) throw new Error(`gemini speech ${res.status}: ${(await res.text()).slice(0, 200)}`)
    const j = (await res.json()) as { candidates?: { content?: { parts?: { inlineData?: { data?: string; mimeType?: string } }[] } }[] }
    const part = j.candidates?.[0]?.content?.parts?.find((p) => p.inlineData?.data)?.inlineData
    if (!part?.data) throw new Error('gemini speech returned no audio')
    const rate = Number(/rate=(\d+)/.exec(part.mimeType ?? '')?.[1]) || 24000
    return { wav_base64: pcmToWavBase64(part.data, rate) }
  }

  async audioJson<T>(req: { system: string; user: string; audio: { mime: string; base64: string }; schema: z.ZodType<T> }): Promise<T> {
    const r = await this.call({
      systemInstruction: { parts: [{ text: req.system }] },
      contents: [{ role: 'user', parts: [{ text: req.user }, { inlineData: { mimeType: req.audio.mime, data: req.audio.base64 } }] }],
      generationConfig: { temperature: 0.2, responseMimeType: 'application/json' },
    }, 'voice')
    const text = (r.candidates?.[0]?.content?.parts ?? []).map((p) => p.text ?? '').join('')
    return req.schema.parse(JSON.parse(stripFences(text)))
  }

  async grounded(req: { system: string; user: string }): Promise<GroundedResult> {
    const r = await this.call({
      systemInstruction: { parts: [{ text: req.system }] },
      contents: [{ role: 'user', parts: [{ text: req.user }] }],
      tools: [this.searchTool()],
      generationConfig: { temperature: 0.2 },
    }, 'search')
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

/** Gemini on Vertex AI: signed in with your Google identity (gcloud or the Cloud Run service account). Cloud credits pay. */
export class VertexLlm extends GeminiLlm {
  constructor(
    model: string,
    private readonly project: string,
    private readonly location: string,
    private readonly getToken: () => Promise<string>,
    fetchImpl: FetchLike = fetch,
    timeoutMs = 45000,
    /** Speech models are often not on the global endpoint. Use a regional one. */
    private readonly speechLocation = 'us-central1',
  ) { super(model, '', fetchImpl, timeoutMs) }

  protected override async target(model: string = this.model, speech = false) {
    const loc = speech ? this.speechLocation : this.location
    const host = loc === 'global' ? 'aiplatform.googleapis.com' : `${loc}-aiplatform.googleapis.com`
    return {
      url: `https://${host}/v1/projects/${encodeURIComponent(this.project)}/locations/${encodeURIComponent(loc)}/publishers/google/models/${encodeURIComponent(model)}:generateContent`,
      headers: { Authorization: `Bearer ${await this.getToken()}` },
    }
  }

  protected override searchTool() { return { googleSearch: {} } }
}
