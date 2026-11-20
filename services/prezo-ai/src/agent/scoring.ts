// Deterministic ranking of angle types for one doctor and one rep. Plain code: explainable and testable.
import type { AngleStat, AngleType, DoctorContext, ViewerContext } from '../contract.js'

/** Starting guesses only. Used when the doctor has told us nothing. Never presented as fact. */
export const AGE_BAND_INTERESTS: Record<string, string[]> = {
  younger: ['tech', 'gaming', 'travel', 'fitness', 'cricket', 'startups', 'movies'],
  mid: ['cricket', 'family', 'investments', 'travel', 'education', 'football', 'music'],
  senior: ['temples', 'heritage', 'wellness', 'history', 'cricket', 'gardening', 'music'],
}

export interface Ranked { type: AngleType; score: number; reasons: string[] }

export function effectiveInterests(d: DoctorContext): { interests: string[]; guessed: boolean } {
  if (d.interests.length > 0) return { interests: d.interests, guessed: false }
  const guess = AGE_BAND_INTERESTS[d.age_band] ?? []
  return { interests: guess.slice(0, 3), guessed: guess.length > 0 }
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
): Ranked[] {
  const { interests, guessed } = effectiveInterests(d)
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

  push('moment', d.open_signals.length > 0 ? 1.6 : 0, [`${d.open_signals.length} open signal(s)`])
  push('academic', d.specialty ? 1.0 : 0, [`specialty: ${d.specialty}`])
  if (interests.length > 0) {
    const base = (guessed ? 0.7 : 0.9) + 0.5 * Math.min(shared.length, 2)
    push('personal', base, [guessed ? 'interests guessed from age band' : 'interests shared by doctor', ...(shared.length ? [`rep shares: ${shared.join(', ')}`] : [])])
  }
  if (interests.length > 0 || hasPlace) {
    const base = 0.85 + (shared.length ? 0.3 : 0) + (hasPlace ? 0.1 : 0)
    push('news', base, [hasPlace ? 'local trending + interest news' : 'interest news'])
  }
  push('local', hasPlace ? 0.8 + (d.locality.notes ? 0.1 : 0) : 0, [`place: ${[d.locality.area, d.locality.city].filter(Boolean).join(', ')}`])

  const order: AngleType[] = ['moment', 'academic', 'personal', 'news', 'local']
  return out.sort((a, b) => b.score - a.score || order.indexOf(a.type) - order.indexOf(b.type))
}

/** Pick the top angles. A card carries every angle type that is possible (up to 5), ranked, and needs at least 3. */
export function selectAngles(ranked: Ranked[], max = 5): Ranked[] {
  return ranked.slice(0, max)
}
