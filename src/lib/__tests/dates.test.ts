// src/lib/__tests/dates.test.ts
import { describe, it, expect } from 'vitest'
import {
  addDays, addMonths, currentMonthKeyIST, endOfMonth, isWithinRange,
  istDayEnd, istDayStart, monthRangeIST, toISTDateStr, todayISTStr,
} from '../dates'

describe('IST date helpers', () => {
  it('uses the IST calendar day, not the UTC day', () => {
    // 2026-10-31 20:00 UTC is already 1 Nov 01:30 in India
    const now = new Date('2026-10-31T20:00:00Z')
    expect(todayISTStr(now)).toBe('2026-11-01')
    expect(currentMonthKeyIST(now)).toBe('2026-11')
  })

  it('maps stored UTC timestamps to the IST calendar day', () => {
    expect(toISTDateStr('2026-10-31T19:00:00+00:00')).toBe('2026-11-01')
    expect(toISTDateStr('2026-10-31T18:00:00Z')).toBe('2026-10-31')
    expect(toISTDateStr('2026-11-05')).toBe('2026-11-05')
    expect(toISTDateStr(null)).toBeNull()
  })

  it('builds IST month ranges with explicit +05:30 offsets', () => {
    const r = monthRangeIST('2026-02')
    expect(r.startDate).toBe('2026-02-01')
    expect(r.endDate).toBe('2026-02-28')
    expect(r.startISO).toBe('2026-02-01T00:00:00+05:30')
    expect(r.endISO).toBe('2026-02-28T23:59:59.999+05:30')
    expect(istDayStart('2026-11-01')).toBe('2026-11-01T00:00:00+05:30')
    expect(istDayEnd('2026-11-01')).toBe('2026-11-01T23:59:59.999+05:30')
  })

  it('counts an early-morning IST visit in the correct month', () => {
    // 00:30 IST on 1 Nov is 19:00 UTC on 31 Oct
    const visit = '2026-10-31T19:00:00+00:00'
    expect(isWithinRange(visit, monthRangeIST('2026-11'))).toBe(true)
    expect(isWithinRange(visit, monthRangeIST('2026-10'))).toBe(false)
  })

  it('does calendar arithmetic across month and year boundaries', () => {
    expect(addDays('2026-03-01', -1)).toBe('2026-02-28')
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01')
    expect(addMonths('2026-01', -1)).toBe('2025-12')
    expect(addMonths('2026-11', 2)).toBe('2027-01')
    expect(endOfMonth('2028-02')).toBe('2028-02-29')
  })
})
