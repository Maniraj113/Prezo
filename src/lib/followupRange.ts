// src/lib/followupRange.ts
// Follow-ups screen periods on the IST calendar: one day, this week (Mon–Sun), this month.
import { addDays, endOfMonth, startOfMonth } from '@/lib/dates'

export type FollowupRange = 'day' | 'week' | 'month'

export function followupRange(range: FollowupRange, date: string): { start: string; end: string } {
  if (range === 'week') {
    const [y, m, d] = date.split('-').map(Number)
    const weekday = new Date(Date.UTC(y, m - 1, d)).getUTCDay() // 0 = Sunday
    const start = addDays(date, -((weekday + 6) % 7))
    return { start, end: addDays(start, 6) }
  }
  if (range === 'month') return { start: startOfMonth(date), end: endOfMonth(date.slice(0, 7)) }
  return { start: date, end: date }
}
