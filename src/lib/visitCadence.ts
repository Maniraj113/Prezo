// src/lib/visitCadence.ts
// =============================================================================
// Visit cadence rules (the "thumb rule") and gamification maths.
//
// Per calendar month (IST), for every active doctor:
//   * the assigned rep visits at least 2 times
//   * the rep's area manager visits at least 1 time
//   * the division manager visits at least 1 time
//
// The database (migration v22: rpt_doctor_cadence / rpt_cadence_scoreboard)
// does the counting. This module only holds the rules, labels and the
// points / badges / pace maths so every screen shows the same numbers.
// Pure functions only: safe on server and client.
// =============================================================================

import { addDays, endOfMonth } from '@/lib/dates'
import { getTenantConfig } from '@/lib/config/tenant'

export type CadenceRole = 'rep' | 'area_manager' | 'division_manager'

export type CadenceTargets = { rep: number; area_manager: number; division_manager: number }

export const DEFAULT_CADENCE_TARGETS: CadenceTargets = { rep: 2, area_manager: 1, division_manager: 1 }

export function getCadenceTargets(tenantId?: string | null): CadenceTargets {
  return getTenantConfig(tenantId).settings.visitCadenceTargets ?? DEFAULT_CADENCE_TARGETS
}

export function isCadenceRole(role: string | null | undefined): role is CadenceRole {
  return role === 'rep' || role === 'area_manager' || role === 'division_manager'
}

export const CADENCE_ROLE_LABEL: Record<CadenceRole, string> = {
  rep: 'Rep',
  area_manager: 'AM',
  division_manager: 'DM',
}

// -----------------------------------------------------------------------------
// Doctor-level cadence (one row of rpt_doctor_cadence)
// -----------------------------------------------------------------------------

export type DoctorCadence = {
  doctorId: string
  doctorName: string
  classification: 'focus' | 'core' | 'non_prescriber'
  specialty: string | null
  area: string | null
  city: string | null
  division: string | null
  dob: string | null
  anniversary: string | null
  convertedDate: string | null
  prescribingStatus: string | null
  assignedRepId: string | null
  areaManagerId: string | null
  divisionManagerId: string | null
  repVisits: number
  repVisitDays: string[]
  amVisits: number
  amVisitDays: string[]
  dmVisits: number
  dmVisitDays: string[]
  otherVisits: number
  lastVisit: string | null
  lastSaleDate: string | null
  repMet: boolean
  /** null when nobody holds that role in the doctor's reporting line */
  amMet: boolean | null
  dmMet: boolean | null
}

export type CadenceLens = 'any' | 'rep' | 'area_manager' | 'division_manager' | 'met'

export const CADENCE_LENS_LABEL: Record<CadenceLens, string> = {
  any: 'Pending',
  rep: 'Rep < 2',
  area_manager: 'AM pending',
  division_manager: 'DM pending',
  met: 'Done',
}

export function isCadenceLens(value: unknown): value is CadenceLens {
  return value === 'any' || value === 'rep' || value === 'area_manager' || value === 'division_manager' || value === 'met'
}

/** True when every applicable visitor reached the monthly target. */
export function isDoctorCadenceMet(d: Pick<DoctorCadence, 'repMet' | 'amMet' | 'dmMet'>): boolean {
  return d.repMet && d.amMet !== false && d.dmMet !== false
}

/** Visits and target for the person in `role` on this doctor. */
export function doctorProgressFor(d: DoctorCadence, role: CadenceRole, targets: CadenceTargets = DEFAULT_CADENCE_TARGETS) {
  if (role === 'rep') return { done: d.repVisits, target: targets.rep, met: d.repMet }
  if (role === 'area_manager') return { done: d.amVisits, target: targets.area_manager, met: d.amMet }
  return { done: d.dmVisits, target: targets.division_manager, met: d.dmMet }
}

/**
 * Whose visits a viewer may see (role-based):
 * rep → own visits only; area manager → rep + AM; division manager, CEO, admin → all three.
 */
export function visibleCadenceRoles(viewerRole: string | null | undefined): CadenceRole[] {
  if (viewerRole === 'rep') return ['rep']
  if (viewerRole === 'area_manager') return ['rep', 'area_manager']
  return ['rep', 'area_manager', 'division_manager']
}

/**
 * Compact chip text for a doctor row, limited to what the viewer may see.
 * Rep: "0 of 2 visits". Managers: "Rep 1/2 · AM ✓ · DM 0/1" (roles nobody holds are skipped).
 */
export function formatDoctorCadence(
  d: DoctorCadence,
  targets: CadenceTargets = DEFAULT_CADENCE_TARGETS,
  viewerRole: string = 'division_manager'
): string {
  const roles = visibleCadenceRoles(viewerRole)
  if (roles.length === 1) {
    const p = doctorProgressFor(d, 'rep', targets)
    return `${Math.min(p.done, p.target)} of ${p.target} visits`
  }
  const parts: string[] = []
  for (const role of roles) {
    const p = doctorProgressFor(d, role, targets)
    if (p.met === null) continue
    parts.push(`${CADENCE_ROLE_LABEL[role]} ${p.met ? '✓' : `${Math.min(p.done, p.target)}/${p.target}`}`)
  }
  return parts.join(' · ')
}

/** "Covered" for the viewer: only the visits they may see must meet the target. */
export function isDoctorCadenceMetFor(d: Pick<DoctorCadence, 'repMet' | 'amMet' | 'dmMet'>, viewerRole: string): boolean {
  const roles = visibleCadenceRoles(viewerRole)
  return d.repMet
    && (!roles.includes('area_manager') || d.amMet !== false)
    && (!roles.includes('division_manager') || d.dmMet !== false)
}

/** Ordered list of who still owes a visit this month, e.g. ['Rep needs 1', 'DM']. */
export function pendingVisitors(d: DoctorCadence, targets: CadenceTargets = DEFAULT_CADENCE_TARGETS): string[] {
  const out: string[] = []
  if (!d.repMet) out.push(`Rep needs ${Math.max(targets.rep - d.repVisits, 1)}`)
  if (d.amMet === false) out.push('AM')
  if (d.dmMet === false) out.push('DM')
  return out
}

// -----------------------------------------------------------------------------
// Month pace
// -----------------------------------------------------------------------------

/** Working days in [from, to] inclusive. `workingDays` are ISO weekdays (1 = Mon … 7 = Sun), default Mon–Fri. */
export function workingDaysBetween(from: string, to: string, workingDays: number[] = [1, 2, 3, 4, 5]): number {
  if (from > to) return 0
  let n = 0
  for (let d = from; d <= to; d = addDays(d, 1)) {
    const iso = new Date(`${d}T00:00:00Z`).getUTCDay() || 7
    if (workingDays.includes(iso)) n++
  }
  return n
}

export type MonthPace = {
  monthKey: string
  /** IST date the pace is measured at (clipped to the month) */
  asOf: string
  isCurrentMonth: boolean
  workingDaysTotal: number
  workingDaysLeft: number
  /** 0..1 share of the month's working days already elapsed (including today) */
  elapsed: number
}

export function monthPace(monthKey: string, todayIST: string, workingDays: number[] = [1, 2, 3, 4, 5]): MonthPace {
  const start = `${monthKey}-01`
  const end = endOfMonth(monthKey)
  const asOf = todayIST < start ? start : todayIST > end ? end : todayIST
  const isCurrentMonth = todayIST >= start && todayIST <= end
  const total = workingDaysBetween(start, end, workingDays)
  const done = todayIST < start ? 0 : workingDaysBetween(start, asOf, workingDays)
  const left = isCurrentMonth ? workingDaysBetween(asOf, end, workingDays) : (todayIST < start ? total : 0)
  return {
    monthKey,
    asOf,
    isCurrentMonth,
    workingDaysTotal: total,
    workingDaysLeft: left,
    elapsed: total === 0 ? 1 : Math.min(1, done / total),
  }
}

/** Doctors that should be done by now if work is spread evenly over the month. */
export function expectedDoneByNow(scopeDoctors: number, pace: MonthPace): number {
  return Math.floor(scopeDoctors * pace.elapsed)
}

/** Visits still needed per remaining working day to close the month. */
export function requiredDailyVisits(visitsStillNeeded: number, pace: MonthPace): number {
  if (visitsStillNeeded <= 0) return 0
  return Math.ceil(visitsStillNeeded / Math.max(pace.workingDaysLeft, 1))
}

// -----------------------------------------------------------------------------
// Scoreboard & gamification (one row of rpt_cadence_scoreboard)
// -----------------------------------------------------------------------------

export type CadenceScore = {
  employeeId: string
  role: string
  scopeDoctors: number
  doctorsMet: number
  doctorsVisited: number
  ownVisits: number
  allVisits: number
  focusDoctors: number
  focusCommitted: number
  coreDoctors: number
  coreMet: number
  streakDays: number
  /** Days this month with at least the daily visit target (e.g. 10 visits) */
  targetDays?: number
  /** Doctors assigned to this person that became committed this month */
  committedDoctors?: number
  /** Visits that earn points (from the tenant's pointsCountFrom date); defaults to allVisits */
  pointsVisits?: number
}

export type PointsConfig = { visit: number; dailyTargetBonus: number; doctorCommitted: number }

/** Default: visit 5 · daily target reached +25 · newly committed doctor 50 (tenant setting gamificationPoints). */
export const CADENCE_POINTS: PointsConfig = { visit: 5, dailyTargetBonus: 25, doctorCommitted: 50 }

export function cadencePoints(
  s: Pick<CadenceScore, 'allVisits' | 'targetDays' | 'committedDoctors' | 'pointsVisits'>,
  pts: PointsConfig = CADENCE_POINTS
): number {
  return (s.pointsVisits ?? s.allVisits) * pts.visit + (s.targetDays ?? 0) * pts.dailyTargetBonus + (s.committedDoctors ?? 0) * pts.doctorCommitted
}

/** Share of doctors in scope where this person met the monthly target (0..100). */
export function coveragePct(s: Pick<CadenceScore, 'scopeDoctors' | 'doctorsMet'>): number {
  if (s.scopeDoctors <= 0) return 0
  return Math.round((s.doctorsMet / s.scopeDoctors) * 100)
}

export type CadenceBadge = { tier: 'gold' | 'silver' | 'bronze'; label: string; icon: string; color: string; bg: string }

const BADGES: (CadenceBadge & { min: number })[] = [
  { min: 100, tier: 'gold', label: 'Gold', icon: '🥇', color: '#A16207', bg: '#FEF9C3' },
  { min: 75, tier: 'silver', label: 'Silver', icon: '🥈', color: '#475569', bg: '#F1F5F9' },
  { min: 50, tier: 'bronze', label: 'Bronze', icon: '🥉', color: '#9A3412', bg: '#FFEDD5' },
]

export function cadenceBadge(pct: number): CadenceBadge | null {
  const hit = BADGES.find(b => pct >= b.min)
  if (!hit) return null
  const { min: _min, ...badge } = hit
  void _min
  return badge
}

export type RankedScore = CadenceScore & { points: number; coverage: number; rank: number }

/** Leaderboard within one role: points desc, then coverage desc, then id for stability. Ties share a rank. */
export function rankScores(rows: CadenceScore[], pts: PointsConfig = CADENCE_POINTS): RankedScore[] {
  const scored = rows.map(r => ({ ...r, points: cadencePoints(r, pts), coverage: coveragePct(r) }))
  scored.sort((a, b) => b.points - a.points || b.coverage - a.coverage || a.employeeId.localeCompare(b.employeeId))
  let rank = 0
  let prevKey = ''
  return scored.map((r, i) => {
    const key = `${r.points}|${r.coverage}`
    if (key !== prevKey) { rank = i + 1; prevKey = key }
    return { ...r, rank }
  })
}

// -----------------------------------------------------------------------------
// Team scope (reporting line via employees.manager_id)
// -----------------------------------------------------------------------------

export type TeamMember = { id: string; role: string; manager_id: string | null; status?: string | null }

/** Everyone below `managerId` (any depth), active only, excluding the manager. */
export function teamBelow(employees: TeamMember[], managerId: string): TeamMember[] {
  const children = new Map<string, TeamMember[]>()
  for (const e of employees) {
    if (!e.manager_id || e.status === 'inactive') continue
    const list = children.get(e.manager_id) ?? []
    list.push(e)
    children.set(e.manager_id, list)
  }
  const out: TeamMember[] = []
  const seen = new Set<string>([managerId])
  const queue = [managerId]
  while (queue.length) {
    const id = queue.shift()!
    for (const c of children.get(id) ?? []) {
      if (seen.has(c.id)) continue
      seen.add(c.id)
      out.push(c)
      queue.push(c.id)
    }
  }
  return out
}

/** Employees whose doctors are in scope for this viewer; null = whole tenant. */
export function cadenceScopeEmployeeIds(
  viewer: { id: string; role: string },
  employees: TeamMember[]
): string[] | null {
  if (viewer.role === 'ceo' || viewer.role === 'admin') return null
  if (viewer.role === 'rep') return [viewer.id]
  return [viewer.id, ...teamBelow(employees, viewer.id).map(e => e.id)]
}

/** Doctor-day helper: day-of-month labels for compact visit timelines ('2026-11-04' → '4'). */
export function dayLabels(days: string[]): string[] {
  return days.map(d => String(Number(d.slice(8, 10))))
}

/** Month key ('YYYY-MM') of a 'YYYY-MM-DD' date. */
export function monthKeyOf(dateStr: string): string {
  return dateStr.slice(0, 7)
}

/** Visits still owed by the person in `role` according to a need code ("210" → rep 2, AM 1, DM 0). */
export function needFromCode(code: string | undefined, role: string): number {
  if (!code) return 0
  if (role === 'area_manager') return Number(code[1]) || 0
  if (role === 'division_manager') return Number(code[2]) || 0
  return Number(code[0]) || 0
}

// -----------------------------------------------------------------------------
// Personal engagement: upcoming birthday / anniversary
// -----------------------------------------------------------------------------

/** Days from `todayIST` until the next yearly recurrence of `dateStr` (0 = today). Feb 29 → Feb 28 in common years. */
export function daysUntilAnnual(dateStr: string | null | undefined, todayIST: string): number | null {
  if (!dateStr || !/^\d{4}-\d{2}-\d{2}/.test(dateStr)) return null
  const month = Number(dateStr.slice(5, 7))
  const day = Number(dateStr.slice(8, 10))
  const year = Number(todayIST.slice(0, 4))
  const today = Date.parse(`${todayIST}T00:00:00Z`)
  const at = (y: number) => {
    const leap = (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0
    const d = month === 2 && day === 29 && !leap ? 28 : day
    return Date.UTC(y, month - 1, d)
  }
  let next = at(year)
  if (next < today) next = at(year + 1)
  return Math.round((next - today) / 86400000)
}

export type Occasion = { kind: 'birthday' | 'anniversary'; inDays: number; label: string }

/** Birthday / anniversary within `windowDays` (default 7), nearest first. */
export function upcomingOccasions(
  doctor: { dob?: string | null; anniversary?: string | null },
  todayIST: string,
  windowDays = 7
): Occasion[] {
  const out: Occasion[] = []
  const add = (kind: Occasion['kind'], value: string | null | undefined) => {
    const n = daysUntilAnnual(value, todayIST)
    if (n === null || n > windowDays) return
    const what = kind === 'birthday' ? '🎂 Birthday' : '💍 Anniversary'
    out.push({ kind, inDays: n, label: n === 0 ? `${what} today — wish them!` : `${what} in ${n} day${n > 1 ? 's' : ''}` })
  }
  add('birthday', doctor.dob)
  add('anniversary', doctor.anniversary)
  return out.sort((a, b) => a.inDays - b.inDays)
}
