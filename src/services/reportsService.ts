// src/services/reportsService.ts
// Executive Reports: shared types and the timeframe helper. The data itself is
// computed in SQL (rpt_missing_details, see reportsScreen.ts; Work details: workDetailsActions.ts).
import { addDays, addMonths, isMonthKey, monthRangeIST, todayISTStr } from '@/lib/dates'

export type TimeframePeriod = 'all' | 'this_month' | 'last_month' | 'last_30_days' | 'this_year'

export interface ItemizedDoctorInfo {
  doctorId: string
  doctorName: string
  specialty?: string | null
  headquarters?: string | null
  territory?: string | null
  division?: string | null
  isCommitted: boolean
  repCalls: number
  managerCalls: number
  totalCalls: number
  totalSales: number
  lastVisitDate?: string | null
  dob?: string | null
  anniversary?: string | null
  statusLabel?: string
}

// Missing birthday & anniversary
export interface MissingDetailsReport {
  headquarters: string
  territory: string
  division: string
  repName: string
  areaManagerName: string
  totalDoctors: number
  withBirthday: number
  missingBirthdayPct: number
  withAnniversary: number
  missingAnniversaryPct: number
  itemizedDoctors?: ItemizedDoctorInfo[]
}

export function getDateRangeForTimeframe(timeframe: string): { startDate: string | null; endDate: string | null } {
  if (timeframe === 'all') return { startDate: null, endDate: null }

  // Specific calendar month in YYYY-MM format (IST calendar)
  if (isMonthKey(timeframe)) {
    const { startDate, endDate } = monthRangeIST(timeframe)
    return { startDate, endDate }
  }

  // All relative timeframes are anchored on the IST calendar, not the server clock.
  const today = todayISTStr()
  const thisMonth = today.slice(0, 7)

  if (timeframe === 'this_month') {
    const { startDate, endDate } = monthRangeIST(thisMonth)
    return { startDate, endDate }
  }

  if (timeframe === 'last_month') {
    const { startDate, endDate } = monthRangeIST(addMonths(thisMonth, -1))
    return { startDate, endDate }
  }

  if (timeframe === 'last_30_days') {
    return { startDate: addDays(today, -30), endDate: today }
  }

  if (timeframe === 'this_year') {
    const year = today.slice(0, 4)
    return { startDate: `${year}-01-01`, endDate: `${year}-12-31` }
  }

  return { startDate: null, endDate: null }
}
