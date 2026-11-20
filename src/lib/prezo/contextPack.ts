// Builds the "context pack" sent to the AI service. Pure function: easy to test.
// De-identified by design: no doctor name, phone, clinic name or address ever goes into the pack.
import { prezoConfig } from './config'
import type { AngleType, ContextPack, DoctorContextOut, DoctorRow, RepRow } from './types'

export function ageBand(dob: string | null, onDate: string): DoctorContextOut['age_band'] {
  if (!dob) return 'unknown'
  const d = new Date(dob), t = new Date(onDate)
  let age = t.getUTCFullYear() - d.getUTCFullYear()
  const m = t.getUTCMonth() - d.getUTCMonth()
  if (m < 0 || (m === 0 && t.getUTCDate() < d.getUTCDate())) age--
  return age < 35 ? 'younger' : age <= 50 ? 'mid' : 'senior'
}

/** Approximate age in whole years, or undefined when the date of birth is missing or unlikely. */
export function ageYears(dob: string | null, onDate: string): number | undefined {
  if (!dob) return undefined
  const d = new Date(dob), t = new Date(onDate)
  let age = t.getUTCFullYear() - d.getUTCFullYear()
  const m = t.getUTCMonth() - d.getUTCMonth()
  if (m < 0 || (m === 0 && t.getUTCDate() < d.getUTCDate())) age--
  return age >= 20 && age <= 100 ? age : undefined
}

export interface DoctorFacts {
  doctor: DoctorRow
  signals: { type: string; detail: string }[]
  lastNotes: string[]
  recentAngles: AngleType[]
  /** Therapy areas of products the rep discussed on recent visits. */
  recentProducts?: { name: string; category?: string }[]
  lastPromise?: string | null
}

export function buildContextPack(
  rep: Pick<RepRow, 'id' | 'preferred_language' | 'strengths'>,
  date: string,
  facts: DoctorFacts[],
  angleStats?: Record<string, { uses: number; engaged: number }>,
): ContextPack {
  return {
    viewer: { rep_id: rep.id, language: rep.preferred_language, strengths: rep.strengths },
    date,
    doctors: facts.map(({ doctor: d, signals, lastNotes, recentAngles, recentProducts, lastPromise }) => ({
      doctor_id: d.id,
      specialty: d.specialty,
      age_band: ageBand(d.dob, date),
      ...(ageYears(d.dob, date) ? { age_years: ageYears(d.dob, date) } : {}),
      ...(d.behavior_notes ? { behavior_notes: d.behavior_notes } : {}),
      ...(d.clinic_name ? { institution: d.clinic_name } : {}),
      // The doctor's public professional name lets the AI look up who they are. Switch off with PREZO_SHARE_DOCTOR_IDENTITY=false.
      ...(prezoConfig.shareDoctorIdentity() ? { doctor_name: d.name.replace(/^dr\.?\s*/i, '').trim() } : {}),
      locality: { area: d.area ?? undefined, city: d.city ?? undefined, notes: d.locality_notes ?? undefined },
      interests: d.interests,
      workload: d.workload ?? undefined,
      best_time: d.best_time_window ?? undefined,
      preferred_language: d.preferred_language,
      open_signals: signals,
      last_notes: lastNotes,
      recently_used_angles: recentAngles,
      recent_products: recentProducts ?? [],
      ...(lastPromise ? { last_promise: lastPromise } : {}),
    })),
    ...(angleStats && Object.keys(angleStats).length ? { angle_stats: angleStats } : {}),
  }
}
