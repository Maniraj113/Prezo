// src/lib/dates.ts
// =============================================================================
// Timezone-safe IST (Asia/Kolkata, UTC+05:30) date-range helpers.
//
// Every helper here returns plain strings and never depends on the server's
// local timezone. Cloud Run runs in UTC, developer laptops run in IST — both
// produce identical results.
//
//  - "Date strings" are calendar days: 'YYYY-MM-DD' (for DATE columns such as
//    sales_logs.log_date, daily_plans.plan_date, doctors.converted_date).
//  - "ISO bounds" are timestamps with an explicit +05:30 offset (for
//    TIMESTAMPTZ columns such as visits.visit_date, visits.created_at).
// =============================================================================

export const IST_OFFSET = '+05:30'
const IST_OFFSET_MS = 330 * 60 * 1000

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/
const MONTH_RE = /^\d{4}-\d{2}$/

/** True when value is a 'YYYY-MM-DD' string. */
export function isDateStr(value: unknown): value is string {
  return typeof value === 'string' && DATE_RE.test(value)
}

/** True when value is a 'YYYY-MM' string. */
export function isMonthKey(value: unknown): value is string {
  return typeof value === 'string' && MONTH_RE.test(value)
}

/** Today's calendar date in IST as 'YYYY-MM-DD'. */
export function todayISTStr(now: Date = new Date()): string {
  return new Date(now.getTime() + IST_OFFSET_MS).toISOString().slice(0, 10)
}

/** Current month in IST as 'YYYY-MM'. */
export function currentMonthKeyIST(now: Date = new Date()): string {
  return todayISTStr(now).slice(0, 7)
}

/** Adds (or subtracts) whole calendar days to a 'YYYY-MM-DD' string. */
export function addDays(dateStr: string, days: number): string {
  const [y, m, d] = dateStr.split('-').map(Number)
  return new Date(Date.UTC(y, m - 1, d + days)).toISOString().slice(0, 10)
}

/** First calendar day of the month containing dateStr. */
export function startOfMonth(dateStr: string): string {
  return `${dateStr.slice(0, 7)}-01`
}

/** Last calendar day of a 'YYYY-MM' month. */
export function endOfMonth(monthKey: string): string {
  const [y, m] = monthKey.split('-').map(Number)
  return new Date(Date.UTC(y, m, 0)).toISOString().slice(0, 10)
}

/** Shifts a 'YYYY-MM' key by n months. */
export function addMonths(monthKey: string, months: number): string {
  const [y, m] = monthKey.split('-').map(Number)
  return new Date(Date.UTC(y, m - 1 + months, 1)).toISOString().slice(0, 7)
}

/** Start of an IST calendar day as an ISO timestamp with +05:30 offset. */
export function istDayStart(dateStr: string): string {
  return `${dateStr}T00:00:00${IST_OFFSET}`
}

/** End of an IST calendar day as an ISO timestamp with +05:30 offset. */
export function istDayEnd(dateStr: string): string {
  return `${dateStr}T23:59:59.999${IST_OFFSET}`
}

/**
 * IST calendar day ('YYYY-MM-DD') on which a timestamp falls.
 * Accepts TIMESTAMPTZ strings ('2026-11-01T20:00:00+00:00'), naive
 * timestamps (treated as UTC, which is how Postgres serialises them) and
 * plain date strings (returned unchanged).
 */
export function toISTDateStr(value: string | null | undefined): string | null {
  if (!value) return null
  if (DATE_RE.test(value)) return value
  const t = Date.parse(value)
  if (Number.isNaN(t)) return value.slice(0, 10)
  return new Date(t + IST_OFFSET_MS).toISOString().slice(0, 10)
}

export type DateRange = {
  /** First calendar day, 'YYYY-MM-DD' */
  startDate: string
  /** Last calendar day, 'YYYY-MM-DD' */
  endDate: string
  /** IST start-of-day timestamp for TIMESTAMPTZ filters */
  startISO: string
  /** IST end-of-day timestamp for TIMESTAMPTZ filters */
  endISO: string
}

/** Builds a DateRange from two calendar days. */
export function rangeFromDates(startDate: string, endDate: string): DateRange {
  return { startDate, endDate, startISO: istDayStart(startDate), endISO: istDayEnd(endDate) }
}

/** Full IST calendar month range for a 'YYYY-MM' key. */
export function monthRangeIST(monthKey: string): DateRange {
  return rangeFromDates(`${monthKey}-01`, endOfMonth(monthKey))
}

/**
 * True when a visit/sale timestamp (or date) falls inside the IST range.
 * Uses calendar-day comparison so it works for both DATE and TIMESTAMPTZ values.
 */
export function isWithinRange(value: string | null | undefined, range: Pick<DateRange, 'startDate' | 'endDate'>): boolean {
  const day = toISTDateStr(value)
  if (!day) return false
  return day >= range.startDate && day <= range.endDate
}

const WEEKDAYS_LONG = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']
const MONTHS_LONG = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December']

/**
 * Day text such as "Tue, 17 Nov" (short) or "Tuesday, 17 Nov" (long) for a 'YYYY-MM-DD' date.
 * Fixed format on purpose: toLocaleDateString differs between the server and the browser and breaks hydration.
 */
export function formatDayText(dateStr: string, style: 'short' | 'long' = 'short'): string {
  const [y, m, d] = dateStr.split('-').map(Number)
  const weekday = WEEKDAYS_LONG[new Date(Date.UTC(y, m - 1, d)).getUTCDay()]
  return `${style === 'long' ? weekday : weekday.slice(0, 3)}, ${d} ${MONTHS_LONG[m - 1].slice(0, 3)}`
}

/** "November 2026" for a 'YYYY-MM' key, with the same fixed format. */
export function formatMonthText(monthKey: string): string {
  const [y, m] = monthKey.split('-').map(Number)
  return `${MONTHS_LONG[m - 1]} ${y}`
}
