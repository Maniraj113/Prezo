// src/lib/__tests/visitCadence.test.ts
import { describe, it, expect } from 'vitest'
import {
  cadenceBadge, cadencePoints, cadenceScopeEmployeeIds, coveragePct, expectedDoneByNow,
  formatDoctorCadence, getCadenceTargets, isDoctorCadenceMet, monthPace, pendingVisitors,
  rankScores, requiredDailyVisits, teamBelow, workingDaysBetween, type CadenceScore, type DoctorCadence,
} from '../visitCadence'
import { mapDoctorCadence } from '@/services/visitCadenceService'

const doctor = (over: Partial<DoctorCadence> = {}): DoctorCadence => ({
  doctorId: 'd1', doctorName: 'Dr. A', classification: 'focus', specialty: null, area: null, city: null,
  division: null, dob: null, anniversary: null, convertedDate: null, prescribingStatus: null,
  assignedRepId: 'r1', areaManagerId: 'a1', divisionManagerId: 'm1',
  repVisits: 0, repVisitDays: [], amVisits: 0, amVisitDays: [], dmVisits: 0, dmVisitDays: [],
  otherVisits: 0, lastVisit: null, lastSaleDate: null, repMet: false, amMet: false, dmMet: false,
  ...over,
})

const score = (over: Partial<CadenceScore> = {}): CadenceScore => ({
  employeeId: 'e', role: 'rep', scopeDoctors: 0, doctorsMet: 0, doctorsVisited: 0, ownVisits: 0,
  allVisits: 0, focusDoctors: 0, focusCommitted: 0, coreDoctors: 0, coreMet: 0, streakDays: 0, ...over,
})

describe('visit cadence thumb rule', () => {
  it('defaults to rep 2, area manager 1, division manager 1', () => {
    expect(getCadenceTargets()).toEqual({ rep: 2, area_manager: 1, division_manager: 1 })
  })

  it('formats per-role progress and skips roles nobody holds', () => {
    expect(formatDoctorCadence(doctor({ repVisits: 1, amMet: true, amVisits: 1 }))).toBe('Rep 1/2 · AM ✓ · DM 0/1')
    expect(formatDoctorCadence(doctor({ repVisits: 3, repMet: true, amMet: null, dmMet: true }))).toBe('Rep ✓ · DM ✓')
  })

  it('a doctor is done only when every applicable visitor met the target', () => {
    expect(isDoctorCadenceMet(doctor({ repMet: true, amMet: true, dmMet: true }))).toBe(true)
    expect(isDoctorCadenceMet(doctor({ repMet: true, amMet: null, dmMet: true }))).toBe(true)
    expect(isDoctorCadenceMet(doctor({ repMet: true, amMet: true, dmMet: false }))).toBe(false)
    expect(pendingVisitors(doctor({ repVisits: 1 }))).toEqual(['Rep needs 1', 'AM', 'DM'])
  })

  it('maps database rows and normalises unknown classification', () => {
    const d = mapDoctorCadence({
      doctor_id: 'x', doctor_name: 'Dr X', classification: 'weird', specialty: null, area: null, city: null,
      division: null, dob: null, anniversary: null, converted_date: null, prescribing_status: null,
      assigned_rep_id: 'r', area_manager_id: null, division_manager_id: null,
      rep_visits: 2, rep_visit_days: ['2026-11-02'], am_visits: 0, am_visit_days: [], dm_visits: 0, dm_visit_days: [],
      other_visits: 0, last_visit: null, last_sale_date: null, rep_met: true, am_met: null, dm_met: null, total_count: 1,
    })
    expect(d.classification).toBe('focus')
    expect(d.repVisits).toBe(2)
    expect(isDoctorCadenceMet(d)).toBe(true)
  })
})

describe('month pace', () => {
  it('counts Mon–Fri working days by default, or the tenant working days', () => {
    // Nov 2026: 30 days; Saturdays 7, 14, 21, 28; Sundays 1, 8, 15, 22, 29
    expect(workingDaysBetween('2026-11-01', '2026-11-30')).toBe(21)
    expect(workingDaysBetween('2026-11-01', '2026-11-30', [1, 2, 3, 4, 5, 6])).toBe(25)
    expect(workingDaysBetween('2026-11-02', '2026-11-01')).toBe(0)
  })

  it('measures elapsed share and days left in the current month', () => {
    const p = monthPace('2026-11', '2026-11-02') // Monday
    expect(p.isCurrentMonth).toBe(true)
    expect(p.workingDaysTotal).toBe(21)
    expect(p.workingDaysLeft).toBe(21)
    expect(p.elapsed).toBeCloseTo(1 / 21)
  })

  it('treats past months as complete and future months as not started', () => {
    expect(monthPace('2026-10', '2026-11-02')).toMatchObject({ isCurrentMonth: false, workingDaysLeft: 0, elapsed: 1, asOf: '2026-10-31' })
    expect(monthPace('2026-12', '2026-11-02')).toMatchObject({ workingDaysLeft: 23, elapsed: 0 })
  })

  it('computes expected progress and required daily visits', () => {
    const p = monthPace('2026-11', '2026-11-13') // 10 of 21 working days done
    expect(expectedDoneByNow(105, p)).toBe(50)
    expect(requiredDailyVisits(0, p)).toBe(0)
    expect(requiredDailyVisits(140, p)).toBe(Math.ceil(140 / p.workingDaysLeft))
  })
})

describe('gamification', () => {
  it('awards points for visits, days the daily target is reached and newly committed doctors', () => {
    // visit 5 · daily target reached +25 · newly committed doctor 50
    expect(cadencePoints({ allVisits: 10, targetDays: 1, committedDoctors: 0 })).toBe(50 + 25)
    expect(cadencePoints({ allVisits: 3, targetDays: 0, committedDoctors: 1 })).toBe(15 + 50)
    expect(cadencePoints({ allVisits: 3 }, { visit: 1, dailyTargetBonus: 0, doctorCommitted: 0 })).toBe(3)
  })

  it('assigns badges at 50 / 75 / 100 % coverage', () => {
    expect(cadenceBadge(49)).toBeNull()
    expect(cadenceBadge(50)?.tier).toBe('bronze')
    expect(cadenceBadge(75)?.tier).toBe('silver')
    expect(cadenceBadge(100)?.tier).toBe('gold')
    expect(coveragePct({ scopeDoctors: 0, doctorsMet: 0 })).toBe(0)
    expect(coveragePct({ scopeDoctors: 3, doctorsMet: 2 })).toBe(67)
  })

  it('ranks by points with shared ranks for ties', () => {
    const ranked = rankScores([
      score({ employeeId: 'a', allVisits: 1 }),
      score({ employeeId: 'b', allVisits: 5 }),
      score({ employeeId: 'c', allVisits: 1 }),
    ])
    expect(ranked.map(r => [r.employeeId, r.rank])).toEqual([['b', 1], ['a', 2], ['c', 2]])
  })
})

describe('team scope', () => {
  const emps = [
    { id: 'dm', role: 'division_manager', manager_id: null },
    { id: 'am1', role: 'area_manager', manager_id: 'dm' },
    { id: 'am2', role: 'area_manager', manager_id: 'dm' },
    { id: 'r1', role: 'rep', manager_id: 'am1' },
    { id: 'r2', role: 'rep', manager_id: 'am2' },
    { id: 'r3', role: 'rep', manager_id: 'am2', status: 'inactive' },
  ]

  it('walks the reporting line to any depth, skipping inactive people', () => {
    expect(teamBelow(emps, 'dm').map(e => e.id).sort()).toEqual(['am1', 'am2', 'r1', 'r2'])
    expect(teamBelow(emps, 'am2').map(e => e.id)).toEqual(['r2'])
  })

  it('scopes by role', () => {
    expect(cadenceScopeEmployeeIds({ id: 'x', role: 'ceo' }, emps)).toBeNull()
    expect(cadenceScopeEmployeeIds({ id: 'r1', role: 'rep' }, emps)).toEqual(['r1'])
    expect(cadenceScopeEmployeeIds({ id: 'am1', role: 'area_manager' }, emps)).toEqual(['am1', 'r1'])
  })
})

describe('personal engagement occasions', () => {
  it('counts days to the next yearly date across the year end and leap days', async () => {
    const { daysUntilAnnual, upcomingOccasions } = await import('../visitCadence')
    expect(daysUntilAnnual('1975-11-02', '2026-11-02')).toBe(0)
    expect(daysUntilAnnual('1975-11-05', '2026-11-02')).toBe(3)
    expect(daysUntilAnnual('1980-01-01', '2026-12-30')).toBe(2)
    expect(daysUntilAnnual('1980-02-29', '2027-02-27')).toBe(1)
    expect(daysUntilAnnual(null, '2026-11-02')).toBeNull()
    const occ = upcomingOccasions({ dob: '1975-11-02', anniversary: '2005-11-06' }, '2026-11-02')
    expect(occ.map(o => [o.kind, o.inDays])).toEqual([['birthday', 0], ['anniversary', 4]])
    expect(upcomingOccasions({ dob: '1975-12-25' }, '2026-11-02')).toEqual([])
  })
})

describe('overdue rule (one definition for count, list and badge)', () => {
  it('uses the last visit, else the date the doctor was added, on the IST calendar', async () => {
    const { getOverdueInfo } = await import('../doctorReasonChips')
    // visited 16 IST days ago → overdue by 1
    expect(getOverdueInfo('2026-10-18T05:00:00Z', '2026-01-01T00:00:00Z', '2026-11-03')).toMatchObject({ daysSince: 16, isOverdue: true, overdueBy: 1 })
    // visited exactly 15 days ago → not overdue
    expect(getOverdueInfo('2026-10-19T05:00:00Z', null, '2026-11-03').isOverdue).toBe(false)
    // 2026-10-18 20:00 UTC is already 19 Oct in India → 15 days → not overdue
    expect(getOverdueInfo('2026-10-18T20:00:00Z', null, '2026-11-03').daysSince).toBe(15)
    // never visited, added 30 days ago → overdue; added 5 days ago → not yet
    expect(getOverdueInfo(null, '2026-10-04T00:00:00Z', '2026-11-03')).toMatchObject({ isOverdue: true, neverVisited: true })
    expect(getOverdueInfo(null, '2026-10-29T00:00:00Z', '2026-11-03').isOverdue).toBe(false)
    // a follow-up date is not a visit: nothing known → not counted
    expect(getOverdueInfo(undefined, undefined, '2026-11-03').isOverdue).toBe(false)
  })
})

describe('role-based visit info', () => {
  it('shows a rep only their own visits, an AM rep + AM, a DM and CEO everything', async () => {
    const { formatDoctorCadence, isDoctorCadenceMetFor } = await import('../visitCadence')
    const d = doctor({ repVisits: 2, repMet: true, amVisits: 0, amMet: false, dmVisits: 1, dmMet: true })
    expect(formatDoctorCadence(d, undefined, 'rep')).toBe('2 of 2 visits')
    expect(formatDoctorCadence(d, undefined, 'area_manager')).toBe('Rep ✓ · AM 0/1')
    expect(formatDoctorCadence(d, undefined, 'division_manager')).toBe('Rep ✓ · AM 0/1 · DM ✓')
    expect(formatDoctorCadence(d, undefined, 'ceo')).toBe('Rep ✓ · AM 0/1 · DM ✓')
    expect(isDoctorCadenceMetFor(d, 'rep')).toBe(true)
    expect(isDoctorCadenceMetFor(d, 'area_manager')).toBe(false)
  })
})

describe('twice / once / not met split', () => {
  it('counts each doctor once by its visit count; totals add up', async () => {
    const { splitByVisits } = await import('@/services/commandCenterService')
    const visits = new Map([['a', 3], ['b', 2], ['c', 1]])
    const s = splitByVisits(['a', 'b', 'c', 'd', 'e'], visits)
    expect(s).toEqual({ twice: 2, once: 1, never: 2 })
    expect(s.twice + s.once + s.never).toBe(5)
  })
})
