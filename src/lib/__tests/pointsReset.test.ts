import { describe, it, expect } from 'vitest'
import { pointsRange, DEFAULT_TENANT_CONFIG } from '../config/tenant'
import { monthRangeIST } from '../dates'
import { cadencePoints } from '../visitCadence'

describe('Leaderboard points reset (pointsCountFrom)', () => {
  const from = DEFAULT_TENANT_CONFIG.settings.pointsCountFrom as string

  it('starts the points window on the reset date inside that month', () => {
    const month = from.slice(0, 7)
    const w = pointsRange(monthRangeIST(month))
    expect(w).not.toBeNull()
    expect(w!.startDate).toBe(from)
    expect(w!.startISO).toBe(`${from}T00:00:00+05:30`)
    expect(w!.endDate).toBe(monthRangeIST(month).endDate)
  })

  it('gives no points for a month entirely before the reset', () => {
    expect(pointsRange(monthRangeIST('2026-10'))).toBeNull()
  })

  it('keeps the full month after the reset month', () => {
    const later = monthRangeIST('2026-12')
    expect(pointsRange(later)).toEqual(later)
  })

  it('counts visit points from pointsVisits, not all visits in the month', () => {
    const pts = { visit: 5, dailyTargetBonus: 25, doctorCommitted: 50 }
    expect(cadencePoints({ allVisits: 40, pointsVisits: 4, targetDays: 1, committedDoctors: 1 }, pts)).toBe(4 * 5 + 25 + 50)
    // Without pointsVisits (older callers) it falls back to all visits
    expect(cadencePoints({ allVisits: 40, targetDays: 0, committedDoctors: 0 }, pts)).toBe(200)
  })
})
