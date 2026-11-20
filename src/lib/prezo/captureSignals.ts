// Turns a saved visit note into facts about the doctor (interests, concerns, events) so the next card is more specific.
// Best effort: a failure here never blocks saving the visit.
import { extractSignals } from './aiClient'
import { getInterestSource, saveSignals } from './repo'

export async function captureVisitSignals(doctorId: string, visitId: string | null, ...texts: (string | null | undefined)[]): Promise<number> {
  const note = texts.filter((t): t is string => !!t && t.trim().length > 3).join('. ').slice(0, 1800)
  if (!visitId || !note) return 0
  try {
    const signals = await extractSignals(note)
    if (signals.length) await saveSignals(doctorId, visitId, signals)
    return signals.length
  } catch (e) {
    console.warn('[prezo] could not capture signals from visit note:', (e as Error).message)
    return 0
  }
}

const PLACEHOLDER = /interests not known yet/i

/**
 * The existing doctor profile already has a "Doctor Interest / Behaviour Note". Reps write interests there in their own words.
 * If the doctor has no structured interests yet, read that note once and record what it says (cricket, temples...).
 */
export async function backfillInterests(doctorId: string, opts: { force?: boolean } = {}): Promise<number> {
  try {
    const src = await getInterestSource(doctorId)
    if (!src || (src.interests.length > 0 && !opts.force) || !src.behavior_notes || PLACEHOLDER.test(src.behavior_notes) || src.behavior_notes.trim().length < 4) return 0
    const signals = (await extractSignals(src.behavior_notes.slice(0, 600))).filter((s) => s.type === 'interest')
    if (signals.length) await saveSignals(doctorId, null, signals)
    return signals.length
  } catch (e) {
    console.warn('[prezo] could not read interests from the doctor note:', (e as Error).message)
    return 0
  }
}
