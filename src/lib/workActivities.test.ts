import { describe, it, expect } from 'vitest'
import { canDeleteActivityLog, activityTypesForRole, listWorkingDates, spanDays } from './workActivities'

describe('listWorkingDates', () => {
  it('skips weekends in a range (Fri 13 Nov to Tue 17 Nov 2026)', () => {
    expect(listWorkingDates('2026-11-13', '2026-11-17')).toEqual(['2026-11-13', '2026-11-16', '2026-11-17'])
  })
  it('a single weekend day gives nothing', () => expect(listWorkingDates('2026-11-14', '2026-11-14')).toEqual([]))
  it('follows the company working days', () => expect(listWorkingDates('2026-11-14', '2026-11-14', [1, 2, 3, 4, 5, 6])).toEqual(['2026-11-14']))
})

describe('spanDays', () => {
  it('counts both ends', () => expect(spanDays('2026-11-13', '2026-11-13')).toBe(1))
  it('a 31 day limit is measurable', () => expect(spanDays('2026-11-01', '2026-12-01')).toBe(31))
})

describe('activityTypesForRole', () => {
  const types = [{ allowedRoles: null, n: 'leave' }, { allowedRoles: ['area_manager', 'division_manager'], n: 'admin' }]
  it('Admin work is for managers only', () => {
    expect(activityTypesForRole(types, 'rep').map(t => t.n)).toEqual(['leave'])
    expect(activityTypesForRole(types, 'area_manager').map(t => t.n)).toEqual(['leave', 'admin'])
  })
})

describe('canDeleteActivityLog', () => {
  it('a person can delete their own entry, on any day', () => expect(canDeleteActivityLog({ isSelf: true, isManager: false })).toBe(true))
  it('a manager can delete a team member\u2019s entry', () => expect(canDeleteActivityLog({ isSelf: false, isManager: true })).toBe(true))
  it('a rep cannot delete someone else\u2019s entry', () => expect(canDeleteActivityLog({ isSelf: false, isManager: false })).toBe(false))
})

import { formatDayText, formatMonthText } from './dates'
describe('fixed date text (same on server and browser)', () => {
  it('short and long day text', () => {
    expect(formatDayText('2026-11-17')).toBe('Tue, 17 Nov')
    expect(formatDayText('2026-11-17', 'long')).toBe('Tuesday, 17 Nov')
  })
  it('month text', () => expect(formatMonthText('2026-11')).toBe('November 2026'))
})
