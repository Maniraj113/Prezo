import { describe, it, expect } from 'vitest'
import { computeReasonChips, getClassificationBadge, sortDoctorsByNeedsAttention, DoctorAttentionSortItem, suggestPlanDoctors } from '../doctorReasonChips'

describe('D-02 Reason Chips Computation', () => {
  it('does NOT add "Promised, not billed" (removed per requirement)', () => {
    const chips = computeReasonChips({
      isCommitted: true,
      billedInLast30Days: false,
      daysSinceLastVisit: 5,
      classification: 'focus'
    })
    expect(chips.some(c => c.id === 'promised_not_billed' as any)).toBe(false)
  })

  it('adds "Overdue N d" when days since last visit is strictly more than 15 days', () => {
    const chipsA = computeReasonChips({
      isCommitted: false,
      billedInLast30Days: false,
      daysSinceLastVisit: 20,
      classification: 'focus'
    })
    expect(chipsA.some(c => c.label === 'Overdue 5d')).toBe(true)

    const chipsB = computeReasonChips({
      isCommitted: false,
      billedInLast30Days: false,
      daysSinceLastVisit: 25,
      classification: 'focus'
    })
    expect(chipsB.some(c => c.label === 'Overdue 10d')).toBe(true)
  })

  it('does NOT add "Overdue" when days since last visit is <= 15 days', () => {
    const chips = computeReasonChips({
      isCommitted: false,
      billedInLast30Days: false,
      daysSinceLastVisit: 14,
      classification: 'focus'
    })
    expect(chips.some(c => c.id === 'overdue')).toBe(false)
  })

  it('provides single-letter classification badges (F, C, N)', () => {
    expect(getClassificationBadge('focus').letter).toBe('F')
    expect(getClassificationBadge('core').letter).toBe('C')
    expect(getClassificationBadge('non_prescriber').letter).toBe('N')
    expect(getClassificationBadge(null).letter).toBe('N')
  })
})

describe('D-05 Default sort "Needs attention"', () => {
  it('places promised-not-billed first, then overdue (largest first), then classification', () => {
    const docs: DoctorAttentionSortItem[] = [
      {
        id: '1',
        name: 'Dr. Regular Focus',
        classification: 'focus',
        isCommitted: false,
        billedInLast30Days: false,
        daysSinceLastVisit: 10,
        cadence: 14 // not overdue
      },
      {
        id: '2',
        name: 'Dr. Very Overdue',
        classification: 'core',
        isCommitted: false,
        billedInLast30Days: false,
        daysSinceLastVisit: 40,
        cadence: 21 // 19 days overdue
      },
      {
        id: '3',
        name: 'Dr. Promised Not Billed',
        classification: 'core',
        isCommitted: true,
        billedInLast30Days: false,
        daysSinceLastVisit: 12,
        cadence: 21
      },
      {
        id: '4',
        name: 'Dr. Slightly Overdue',
        classification: 'focus',
        isCommitted: false,
        billedInLast30Days: false,
        daysSinceLastVisit: 20,
        cadence: 14 // 6 days overdue
      }
    ]

    const sorted = [...docs].sort(sortDoctorsByNeedsAttention)

    // Expected order:
    // 1. Dr. Promised Not Billed (committed with 0 sales)
    // 2. Dr. Very Overdue (19 days overdue)
    // 3. Dr. Slightly Overdue (6 days overdue)
    // 4. Dr. Regular Focus (not overdue, focus)
    expect(sorted[0].id).toBe('3')
    expect(sorted[1].id).toBe('2')
    expect(sorted[2].id).toBe('4')
    expect(sorted[3].id).toBe('1')
  })
})

describe('P-01 Plan My Day Suggestion Engine', () => {
  it('suggests up to 10 doctors prioritizing promised-not-billed, overdue, focus, and same area', () => {
    const doctors = [
      { id: 'd1', name: 'Dr. Alpha', converted_date: null, classification: null, area: 'Anna Nagar' },
      { id: 'd2', name: 'Dr. Beta', converted_date: '2026-10-01', classification: null, area: 'T Nagar' }, // Promised not billed
      { id: 'd3', name: 'Dr. Gamma', converted_date: null, classification: 'focus', area: 'Anna Nagar' }, // Focus
      { id: 'd4', name: 'Dr. Delta', converted_date: null, classification: 'focus', area: 'T Nagar' },
      { id: 'd5', name: 'Dr. Epsilon', converted_date: null, classification: null, area: 'T Nagar' },
    ]

    const metaMap = new Map()
    // Dr. Beta: committed, no sales in 30 days
    metaMap.set('d2', { billedInLast30Days: false, daysSince: 5 })
    // Dr. Delta: focus (cadence 14), daysSince 30 => overdue by 16 days
    metaMap.set('d4', { billedInLast30Days: false, daysSince: 30 })

    const suggested = suggestPlanDoctors(doctors, metaMap, 3)

    expect(suggested.length).toBe(3)
    // d2 is promised-not-billed
    expect(suggested[0].id).toBe('d2')
    // d4 is overdue 16 days
    expect(suggested[1].id).toBe('d4')
    // d3 is focus or d5 in same area (T Nagar)
  })
})
