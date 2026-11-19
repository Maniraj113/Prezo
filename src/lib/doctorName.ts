// src/lib/doctorName.ts
// Standard doctor name: always starts with "Dr." and the name itself is in CAPITALS, e.g. "Dr. ARUN KUMAR I".
// The same rule runs in the database (app_std_doctor_name, migration v41), so every way of adding or
// editing a doctor ends up the same. Keep the two in step.

// "DR", "DR.", "DR ." or "DOCTOR" at the start (repeated), only as a whole word: "DRAVID" and "DRISHTI" are names, not a prefix.
const PREFIX = /^((DR|DOCTOR)\b[\s.]*)+/
// While typing, a prefix counts only once something (space or dot) follows it, so "DR" on its way to "DRISHTI" is kept.
const PREFIX_TYPED = /^((DR|DOCTOR)\b[\s.]+)+/

/** The stored form of a name: "dr .arun  kumar i" → "Dr. ARUN KUMAR I". Empty stays empty. */
export function formatDoctorName(raw: string | null | undefined): string {
  const v = (raw ?? '').replace(/\s+/g, ' ').trim().toUpperCase()
  if (!v) return ''
  const rest = v.replace(PREFIX, '').trim()
  return rest ? `Dr. ${rest}` : 'Dr.'
}

/** What a name box holds before anything is typed. */
export const DOCTOR_NAME_START = 'Dr. '

/** For a text box: "Dr. " is always in front (even while empty) and the name after it is in capitals. */
export function formatDoctorNameLive(raw: string): string {
  const v = raw.replace(/\s+/g, ' ').trimStart().toUpperCase()
  return DOCTOR_NAME_START + v.replace(PREFIX_TYPED, '').trimStart()
}

/** The name without "Dr.": "Dr. ARUN" → "ARUN". Use it to check that a real name was given. */
export function doctorNameBody(raw: string | null | undefined): string {
  return formatDoctorName(raw).replace(/^Dr\.\s*/, '')
}
