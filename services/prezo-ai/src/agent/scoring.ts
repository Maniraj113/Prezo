// Deterministic ranking of angle types for one doctor and one rep. Plain code: explainable and testable.
import type { AngleStat, AngleType, DoctorContext, ViewerContext } from '../contract.js'

/** Starting guesses only. Used when the doctor has told us nothing. Never presented as fact. */
export const AGE_BAND_INTERESTS: Record<string, string[]> = {
  younger: ['tech', 'gaming', 'travel', 'fitness', 'cricket', 'startups', 'movies'],
  mid: ['cricket', 'family', 'investments', 'travel', 'education', 'football', 'music'],
  senior: ['temples', 'heritage', 'wellness', 'history', 'cricket', 'gardening', 'music'],
}

/** Signals that are events in the doctor's life or practice. Interests feed the personal angle; concerns are not a "moment". */
const MOMENT_TYPES = new Set(['new_clinic', 'expansion', 'conference', 'birthday', 'family_event'])
export const momentSignals = (d: DoctorContext) => d.open_signals.filter((s) => MOMENT_TYPES.has(s.type))

export interface Ranked { type: AngleType; score: number; reasons: string[] }

export type InterestSource = 'doctor' | 'public' | 'age_guess' | 'none'

/**
 * Interests, in order of trust: what the doctor told the rep; what their public professional profile says (found by
 * the research step); and only as a last resort a starting guess from the age band, always labelled as a guess.
 */
export function effectiveInterests(d: DoctorContext, found: string[] = []): { interests: string[]; guessed: boolean; source: InterestSource } {
  if (d.interests.length > 0) return { interests: d.interests, guessed: false, source: 'doctor' }
  if (found.length > 0) return { interests: found.slice(0, 3), guessed: false, source: 'public' }
  const guess = AGE_BAND_INTERESTS[d.age_band] ?? []
  return guess.length > 0 ? { interests: guess.slice(0, 3), guessed: true, source: 'age_guess' } : { interests: [], guessed: false, source: 'none' }
}

function overlap(a: string[], b: string[]): string[] {
  const set = new Set(b.map((x) => x.toLowerCase()))
  return a.filter((x) => set.has(x.toLowerCase()))
}

function learnFactor(stat: AngleStat | undefined): number {
  if (!stat) return 1
  const rate = (stat.engaged + 1) / (stat.uses + 2) // smoothed: starts at 0.5
  return Math.min(1.3, Math.max(0.7, 0.7 + rate * 0.6))
}

export function rankAngles(
  viewer: ViewerContext,
  d: DoctorContext,
  stats?: Record<string, AngleStat>,
  foundInterests: string[] = [],
): Ranked[] {
  const { interests, guessed } = effectiveInterests(d, foundInterests)
  const shared = overlap(interests, viewer.strengths)
  const hasPlace = !!(d.locality.city || d.locality.area)
  const out: Ranked[] = []

  const push = (type: AngleType, base: number, reasons: string[]) => {
    if (base <= 0) return
    let score = base
    if (d.recently_used_angles.includes(type)) { score *= 0.6; reasons.push('used recently') }
    const lf = learnFactor(stats?.[type])
    if (lf !== 1) reasons.push(`learning x${lf.toFixed(2)}`)
    score *= lf
    out.push({ type, score: Number(score.toFixed(3)), reasons })
  }

  const moments = momentSignals(d)
  push('moment', moments.length > 0 ? 1.6 : 0, [`${moments.length} open event(s)`])
  push('academic', d.specialty ? 1.0 : 0, [`specialty: ${d.specialty}`])
  if (interests.length > 0) {
    const base = (guessed ? 0.7 : 0.9) + 0.5 * Math.min(shared.length, 2)
    push('personal', base, [guessed ? 'interests guessed from age band' : 'interests shared by doctor', ...(shared.length ? [`rep shares: ${shared.join(', ')}`] : [])])
  }
  // News: local trending (needs a place) and important health news (always available).
  push('news', 0.85 + (hasPlace ? 0.1 : 0), [hasPlace ? 'local trending + important health news' : 'important health news'])
  push('local', hasPlace ? 0.8 + (d.locality.notes ? 0.1 : 0) : 0, [`place: ${[d.locality.area, d.locality.city].filter(Boolean).join(', ')}`])

  const order: AngleType[] = ['moment', 'academic', 'personal', 'news', 'local']
  return out.sort((a, b) => b.score - a.score || order.indexOf(a.type) - order.indexOf(b.type))
}

/** Pick the top angles. A card carries every angle type that is possible (up to 5), ranked, and needs at least 3. */
export function selectAngles(ranked: Ranked[], max = 5): Ranked[] {
  return ranked.slice(0, max)
}
