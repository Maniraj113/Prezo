// Offline stand-in for Gemini. Deterministic. Lets the whole service run and be tested with no network or key.
import type { z } from 'zod'
import type { ComposeInput } from '../agent/compose.js'
import { mockCompose } from './mockCompose.js'
import { mockSignals } from '../signals/mockSignals.js'
import type { Llm, Purpose } from './types.js'

export class MockLlm implements Llm {
  readonly name = 'mock'
  readonly model = 'mock-deterministic'
  async speech(): Promise<{ wav_base64: string }> {
    throw new Error('speech needs the live model')
  }

  async audioJson<T>(req: { schema: z.ZodType<T> }): Promise<T> {
    return req.schema.parse({
      transcript: '[Demo] Met the doctor. He liked the product and will try it with five patients. Visit again in two weeks.',
      note: '[Demo] Doctor liked the product and will try it with five patients.',
      products_pushed: [], response: 'interested', promise: '[Demo] Will try with five patients', next_action: 'Visit again', follow_up_days: 14, signals: [],
    })
  }

  async json<T>(req: { purpose: Purpose; system: string; user: string; input: unknown; schema: z.ZodType<T> }): Promise<T> {
    let result: unknown
    if (req.purpose === 'plan') result = { calls: (req.input as { default_plan: unknown }).default_plan }
    else if (req.purpose === 'compose') result = mockCompose(req.input as ComposeInput)
    else if (req.purpose === 'judge') result = { verdicts: ((req.input as { items: { type: string }[] }).items).map((i) => ({ type: i.type, score: 2, reason: 'mock judge' })) }
    else result = { signals: mockSignals((req.input as { note: string }).note) }
    return req.schema.parse(result)
  }
}
