import type { z } from 'zod'

export type Purpose = 'plan' | 'compose' | 'signals' | 'judge'

export interface GroundedResult {
  text: string
  chunks: { uri: string; title: string }[]
  /** Which parts of the text are backed by which chunks (byte offsets, as returned by the API). */
  supports: { start: number; end: number; chunkIndices: number[] }[]
}

/** The only thing the agent knows about a model. Swap implementations without touching agent code. */
export interface Llm {
  readonly name: string
  readonly model: string
  json<T>(req: { purpose: Purpose; system: string; user: string; input: unknown; schema: z.ZodType<T> }): Promise<T>
  /** Listens to audio and returns JSON. Not every model offers it. */
  audioJson?<T>(req: { system: string; user: string; audio: { mime: string; base64: string }; schema: z.ZodType<T> }): Promise<T>
  /** Text to speech. Not every model offers it. */
  speech?(req: { text: string; model: string; voice: string }): Promise<{ wav_base64: string }>
  grounded?(req: { system: string; user: string }): Promise<GroundedResult>
}
