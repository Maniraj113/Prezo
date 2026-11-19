// src/lib/workActivities.ts
// Rules of "My days" that do not need the database: which days a request covers, which day types a role can
// pick, and the starting list for a new company. Used by the server actions and the screen.
import { addDays } from '@/lib/dates'

export type WorkActivityType = {
  id: string
  code: string
  label: string
  color: string
  countsAsWorkingDay: boolean
  requiresNote: boolean
  allowedRoles: string[] | null
}

/** Longest range a person can record at once. */
export const MAX_RANGE_DAYS = 31

/** Typo guard: a day cannot be more than this many days in the past (a wrong year, for example). */
export const MAX_DAYS_BACK = 366

/** Starting list for a company that has none. Edited later in settings; no Holiday and no half-day for now. */
export const DEFAULT_WORK_ACTIVITY_TYPES = [
  { code: 'leave',      label: 'Leave',      color: '#FCA5A5', counts_as_working_day: false, requires_note: true,  allowed_roles: null, pay_factor: 0, sort_order: 1 },
  { code: 'meeting',    label: 'Meeting',    color: '#93C5FD', counts_as_working_day: true,  requires_note: false, allowed_roles: null, pay_factor: 1, sort_order: 2 },
  { code: 'training',   label: 'Training',   color: '#C4B5FD', counts_as_working_day: true,  requires_note: false, allowed_roles: null, pay_factor: 1, sort_order: 3 },
  { code: 'admin_work', label: 'Admin work', color: '#FDBA74', counts_as_working_day: true,  requires_note: false, allowed_roles: ['area_manager', 'division_manager'], pay_factor: 1, sort_order: 4 },
  { code: 'other',      label: 'Other',      color: '#CBD5E1', counts_as_working_day: true,  requires_note: true,  allowed_roles: null, pay_factor: 1, sort_order: 5 },
]

/** Day types a person with this role may pick (a type with no roles is for everyone). */
export function activityTypesForRole<T extends { allowedRoles: string[] | null }>(types: T[], role: string): T[] {
  return types.filter(t => !t.allowedRoles || t.allowedRoles.includes(role))
}

/** ISO weekday: 1 = Monday … 7 = Sunday. */
export function isoWeekday(dateStr: string): number {
  return new Date(`${dateStr}T00:00:00Z`).getUTCDay() || 7
}

/** The working days from `from` to `to` (inclusive). Weekends and other non-working weekdays are skipped. */
export function listWorkingDates(from: string, to: string, workingDays: number[] = [1, 2, 3, 4, 5]): string[] {
  const out: string[] = []
  for (let d = from; d <= to; d = addDays(d, 1)) {
    if (workingDays.includes(isoWeekday(d))) out.push(d)
  }
  return out
}

/** Number of calendar days from `from` to `to`, inclusive. */
export function spanDays(from: string, to: string): number {
  return Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86400000) + 1
}

/** A person may delete their own entry (any day); a manager can delete any entry of their team. */
export function canDeleteActivityLog(opts: { isSelf: boolean; isManager: boolean }): boolean {
  return opts.isSelf || opts.isManager
}
