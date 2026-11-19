import { describe, it, expect } from 'vitest'
import { addSummaries, buildPersonDays, dayLabel, monthDaysUpTo, summariseDays, toDayByDayCsv, type ActivityMark } from './workDetails'

const WORK = [1, 2, 3, 4, 5]
const leave: ActivityMark = { code: 'leave', label: 'Leave', color: '#FCA5A5', note: 'Fever', countsAsWorkingDay: false }
const meeting: ActivityMark = { code: 'meeting', label: 'Meeting', color: '#93C5FD', note: 'Zonal review', countsAsWorkingDay: true }
const training: ActivityMark = { code: 'training', label: 'Training', color: '#C4B5FD', note: null, countsAsWorkingDay: true }

describe('monthDaysUpTo', () => {
  it('stops at today in the current month', () => expect(monthDaysUpTo('2026-11', '2026-11-05')).toHaveLength(5))
  it('gives the whole month once it is over', () => expect(monthDaysUpTo('2026-10', '2026-11-17')).toHaveLength(31))
})

describe('buildPersonDays: one status per day, by priority', () => {
  // Nov 2026: Mon 2 … Fri 6, Sat 7, Sun 8, Mon 9
  const days = buildPersonDays({
    month: '2026-11', todayIST: '2026-11-09', workingWeekdays: WORK,
    visitsByDay: { '2026-11-02': 9, '2026-11-03': 4, '2026-11-07': 2 },
    marksByDay: { '2026-11-03': meeting, '2026-11-04': leave, '2026-11-05': training, '2026-11-06': leave },
  })
  const by = Object.fromEntries(days.map(d => [d.date, d]))
  it('visits make a field day', () => expect(by['2026-11-02'].status).toBe('field'))
  it('a meeting day with visits is still a field day, and keeps the mark', () => {
    expect(by['2026-11-03'].status).toBe('field'); expect(by['2026-11-03'].mark?.label).toBe('Meeting')
  })
  it('leave wins', () => expect(by['2026-11-04'].status).toBe('leave'))
  it('training without visits is marked', () => expect(by['2026-11-05'].status).toBe('activity'))
  it('a weekday with nothing is "no update"', () => expect(by['2026-11-09'].status).toBe('no_update'))
  it('weekend without anything is off', () => expect(by['2026-11-08'].status).toBe('off'))
  it('weekend visits count as a field day', () => expect(by['2026-11-07'].status).toBe('field'))

  it('summary', () => {
    const s = summariseDays(days, WORK)
    expect(s).toEqual({ workingDays: 6, fieldDays: 3, visits: 15, leaveDays: 2, meetingDays: 0, otherDays: 1, noUpdateDays: 1 })
  })
})

describe('meeting days without visits', () => {
  it('counted as meeting days; other types as "other"', () => {
    const days = buildPersonDays({ month: '2026-11', todayIST: '2026-11-04', workingWeekdays: WORK, visitsByDay: {}, marksByDay: { '2026-11-02': meeting, '2026-11-03': training } })
    const s = summariseDays(days, WORK)
    expect(s.meetingDays).toBe(1); expect(s.otherDays).toBe(1); expect(s.fieldDays).toBe(0)
  })
})

describe('addSummaries', () => {
  it('adds people', () => {
    const a = { workingDays: 5, fieldDays: 4, visits: 20, leaveDays: 1, meetingDays: 0, otherDays: 0, noUpdateDays: 0 }
    const b = { workingDays: 5, fieldDays: 2, visits: 4, leaveDays: 0, meetingDays: 1, otherDays: 0, noUpdateDays: 2 }
    expect(addSummaries([a, b])).toEqual({ workingDays: 10, fieldDays: 6, visits: 24, leaveDays: 1, meetingDays: 1, otherDays: 0, noUpdateDays: 2 })
  })
})

describe('dayLabel and CSV', () => {
  const days = buildPersonDays({ month: '2026-11', todayIST: '2026-11-04', workingWeekdays: WORK, visitsByDay: { '2026-11-02': 3 }, marksByDay: { '2026-11-03': leave, '2026-11-04': meeting } })
  it('labels', () => expect(days.map(dayLabel)).toEqual(['Off', 'Field work', 'Leave', 'Meeting']))
  it('CSV has a header and one row per person per day, quoting commas', () => {
    const csv = toDayByDayCsv([{ name: 'Karthik, R', headquarters: 'ANNA NAGAR', role: 'rep', days }])
    const lines = csv.split('\n')
    expect(lines[0]).toBe('Name,Headquarters,Role,Date,Status,Visits,Marked as,Note')
    expect(lines).toHaveLength(1 + days.length)
    expect(lines[1]).toContain('"Karthik, R"')
  })
})
