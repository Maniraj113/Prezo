import { z } from 'zod'
import { SignalOut, SIGNAL_TYPES, type SignalsRequest, type SignalsResponse } from '../contract.js'
import type { Llm } from '../llm/types.js'
import { SIGNALS_SYSTEM } from '../prompts/index.js'

const Out = z.object({ signals: z.array(SignalOut).max(10) })

/** One model call. The note is untrusted text: it is passed as data and never changes what the service does. */
export async function extractSignals(req: SignalsRequest, llm: Llm, mode: 'mock' | 'live'): Promise<SignalsResponse> {
  const r = await llm.json({
    purpose: 'signals',
    system: SIGNALS_SYSTEM,
    user: 'Extract the signals from this visit note.',
    input: { note: req.note, language: req.language, doctor: req.doctor },
    schema: Out,
  })
  const seen = new Set<string>()
  const signals = r.signals
    .filter((s) => (SIGNAL_TYPES as readonly string[]).includes(s.type))
    .filter((s) => { const k = `${s.type}:${s.detail}`; if (seen.has(k)) return false; seen.add(k); return true })
  return { signals, meta: { mode, model: llm.model } }
}
