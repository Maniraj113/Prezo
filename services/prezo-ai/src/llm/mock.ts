// Offline stand-in for Gemini. Deterministic. Lets the whole service run and be tested with no network or key.
import type { z } from 'zod'
import type { ComposeInput } from '../agent/compose.js'
import { mockCompose } from './mockCompose.js'
import { mockSignals } from '../signals/mockSignals.js'
import type { Llm, Purpose } from './types.js'

export class MockLlm implements Llm {
  readonly name = 'mock'
  readonly model = 'mock-deterministic'
  async json<T>(req: { purpose: Purpose; system: string; user: string; input: unknown; schema: z.ZodType<T> }): Promise<T> {
    let result: unknown
    if (req.purpose === 'plan') result = { calls: (req.input as { default_plan: unknown }).default_plan }
    else if (req.purpose === 'compose') result = mockCompose(req.input as ComposeInput)
    else result = { signals: mockSignals((req.input as { note: string }).note) }
    return req.schema.parse(result)
  }
}
