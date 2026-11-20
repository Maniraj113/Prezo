import { z } from 'zod'
import { extractSignals } from './aiClient'
import { getPlanDate, getRepByCode, getRepById, saveFeedback, saveSignals } from './repo'
import { ANGLE_TYPES, type AngleType, type SignalOut } from './types'

export const FeedbackBody = z.object({
  rep: z.string().min(1).max(32).optional(),
  rep_id: z.string().uuid().optional(),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  doctor_id: z.string().uuid(),
  card_id: z.string().uuid().nullable().optional(),
  angles_used: z.array(z.enum(ANGLE_TYPES as [string, ...string[]])).max(5).default([]),
  reaction: z.enum(['engaged', 'neutral', 'not_interested']),
  clinic_busy: z.enum(['busy', 'normal', 'quiet']).nullable().optional(),
  doctor_mood: z.enum(['relaxed', 'curious', 'rushed', 'low']).nullable().optional(),
  committed: z.boolean().default(false),
  confident: z.boolean().nullable().optional(),
  note: z.string().trim().max(1000).nullable().optional(),
})
export type FeedbackBody = z.infer<typeof FeedbackBody>

export async function recordFeedback(body: FeedbackBody): Promise<{ visitId: string; signals: SignalOut[]; warning?: string }> {
  const rep = body.rep_id ? await getRepById(body.rep_id) : body.rep ? await getRepByCode(body.rep) : null
  if (!rep) throw new Error('Unknown rep')
  const date = body.date ?? (await getPlanDate(rep.id))
  if (!date) throw new Error('No plan date for this rep')
  const { visitId } = await saveFeedback({
    repId: rep.id, doctorId: body.doctor_id, cardId: body.card_id ?? null, date,
    anglesUsed: body.angles_used as AngleType[], reaction: body.reaction,
    clinicBusy: body.clinic_busy ?? null, doctorMood: body.doctor_mood ?? null, committed: body.committed,
    confident: body.confident ?? null, note: body.note || null, language: rep.preferred_language,
  })
  let signals: SignalOut[] = []
  let warning: string | undefined
  if (body.note) {
    try { signals = await extractSignals(body.note, rep.preferred_language); await saveSignals(body.doctor_id, visitId, signals) }
    catch (e) { warning = `Saved, but the AI service could not read the note: ${(e as Error).message}` }
  }
  return { visitId, signals, warning }
}
