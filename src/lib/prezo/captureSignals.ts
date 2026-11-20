// Turns a saved visit note into facts about the doctor (interests, concerns, events) so the next card is more specific.
// Best effort: a failure here never blocks saving the visit.
import { extractSignals } from './aiClient'
import { saveSignals } from './repo'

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
