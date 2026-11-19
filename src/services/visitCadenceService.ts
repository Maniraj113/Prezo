// src/services/visitCadenceService.ts
// =============================================================================
// Visit cadence data access (migration v22).
//
// Every call is ONE database round trip that returns only what the screen
// shows: a page of doctors (with total count) or one row per employee.
// No visit rows travel to the app server or the browser.
// =============================================================================

import type { CadenceScoreDbRow, DoctorCadenceDbRow } from '@/types/database'
import { getDailyVisitTarget, getGamificationPoints, getWorkingDays, newlyCommittedRange, pointsRange } from '@/lib/config/tenant'
import { callRpc, getPersonPoints } from '@/services/screenData'
import { monthRangeIST } from '@/lib/dates'
import {
  DEFAULT_CADENCE_TARGETS,
  cadenceBadge,
  cadenceScopeEmployeeIds,
  expectedDoneByNow,
  isCadenceRole,
  monthKeyOf,
  monthPace,
  rankScores,
  requiredDailyVisits,
  type CadenceBadge,
  type CadenceLens,
  type CadenceRole,
  type CadenceScore,
  type CadenceTargets,
  type DoctorCadence,
  type MonthPace,
  type RankedScore,
} from '@/lib/visitCadence'

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- rpc() overloads differ between typed and untyped clients
type RpcClient = { rpc: (...args: any[]) => any }

const MIGRATION_HINT =
  'Database migration v22 (db/migrations/migration_v22_visit_cadence.sql) has not been applied to this database.'

function rpcError(fn: string, message: string): Error {
  if (/could not find the function|PGRST202|does not exist/i.test(message)) {
    return new Error(`${MIGRATION_HINT} (${fn})`)
  }
  return new Error(`${fn} failed: ${message}`)
}

function clean(args: Record<string, unknown>): Record<string, unknown> {
  const out: Record<string, unknown> = {}
  for (const [k, v] of Object.entries(args)) {
    if (v === undefined || v === null) continue
    if (Array.isArray(v) && v.length === 0) continue
    if (typeof v === 'string' && v.trim() === '') continue
    out[k] = v
  }
  return out
}

const CLASSES = new Set(['focus', 'core', 'non_prescriber'])

export function mapDoctorCadence(r: DoctorCadenceDbRow): DoctorCadence {
  return {
    doctorId: r.doctor_id,
    doctorName: r.doctor_name,
    classification: (CLASSES.has(r.classification) ? r.classification : 'focus') as DoctorCadence['classification'],
    specialty: r.specialty,
    area: r.area,
    city: r.city,
    division: r.division,
    dob: r.dob,
    anniversary: r.anniversary,
    convertedDate: r.converted_date,
    prescribingStatus: r.prescribing_status,
    assignedRepId: r.assigned_rep_id,
    areaManagerId: r.area_manager_id,
    divisionManagerId: r.division_manager_id,
    repVisits: Number(r.rep_visits) || 0,
    repVisitDays: r.rep_visit_days ?? [],
    amVisits: Number(r.am_visits) || 0,
    amVisitDays: r.am_visit_days ?? [],
    dmVisits: Number(r.dm_visits) || 0,
    dmVisitDays: r.dm_visit_days ?? [],
    otherVisits: Number(r.other_visits) || 0,
    lastVisit: r.last_visit,
    lastSaleDate: r.last_sale_date,
    repMet: Boolean(r.rep_met),
    amMet: r.am_met,
    dmMet: r.dm_met,
  }
}

export function mapCadenceScore(r: CadenceScoreDbRow): CadenceScore {
  return {
    employeeId: r.employee_id,
    role: r.role,
    scopeDoctors: Number(r.scope_doctors) || 0,
    doctorsMet: Number(r.doctors_met) || 0,
    doctorsVisited: Number(r.doctors_visited) || 0,
    ownVisits: Number(r.own_visits) || 0,
    allVisits: Number(r.all_visits) || 0,
    focusDoctors: Number(r.focus_doctors) || 0,
    focusCommitted: Number(r.focus_committed) || 0,
    coreDoctors: Number(r.core_doctors) || 0,
    coreMet: Number(r.core_met) || 0,
    streakDays: Number(r.streak_days) || 0,
  }
}

export type DoctorCadenceQuery = {
  tenantId: string
  /** 'YYYY-MM' (IST) */
  month: string
  /** Doctors assigned to these employees; omit / null for the whole tenant */
  assignedRepIds?: string[] | null
  division?: string | null
  doctorIds?: string[] | null
  classification?: 'focus' | 'core' | 'non_prescriber' | null
  lens?: CadenceLens | null
  search?: string | null
  /** Page size; omit for all matching doctors (keep under 1,000 — API row cap) */
  limit?: number | null
  offset?: number
  targets?: CadenceTargets
}

/** One page of doctors (least visited first) plus the total matching count. */
export async function getDoctorCadencePage(
  supabase: RpcClient,
  q: DoctorCadenceQuery
): Promise<{ rows: DoctorCadence[]; total: number }> {
  const targets = q.targets ?? DEFAULT_CADENCE_TARGETS
  const { data, error } = await supabase.rpc('rpt_doctor_cadence', clean({
    p_tenant_id: q.tenantId,
    p_month: q.month,
    p_assigned_rep_ids: q.assignedRepIds,
    p_division: q.division,
    p_doctor_ids: q.doctorIds,
    p_classification: q.classification,
    p_unmet: q.lens,
    p_search: q.search?.trim(),
    p_rep_target: targets.rep,
    p_manager_target: targets.area_manager,
    p_limit: q.limit,
    p_offset: q.offset && q.offset > 0 ? q.offset : undefined,
  }))
  if (error) throw rpcError('rpt_doctor_cadence', error.message || String(error))
  const rows = (data ?? []) as DoctorCadenceDbRow[]
  return { rows: rows.map(mapDoctorCadence), total: rows.length ? Number(rows[0].total_count) : 0 }
}

/** Cadence for exactly these doctors (e.g. the doctors on one list page), keyed by doctor id. */
export async function getCadenceForDoctors(
  supabase: RpcClient,
  opts: { tenantId: string; month: string; doctorIds: string[]; targets?: CadenceTargets }
): Promise<Record<string, DoctorCadence>> {
  if (opts.doctorIds.length === 0) return {}
  const out: Record<string, DoctorCadence> = {}
  // Chunk to keep the request small and under the API row cap
  for (let i = 0; i < opts.doctorIds.length; i += 500) {
    const { rows } = await getDoctorCadencePage(supabase, {
      tenantId: opts.tenantId,
      month: opts.month,
      doctorIds: opts.doctorIds.slice(i, i + 500),
      targets: opts.targets,
    })
    for (const r of rows) out[r.doctorId] = r
  }
  return out
}

/** One row per active employee of the tenant (≈ head count, well under the row cap). */
export async function getCadenceScoreboard(
  supabase: RpcClient,
  opts: { tenantId: string; month: string; asOf: string; targets?: CadenceTargets; workingDays?: number[] }
): Promise<CadenceScore[]> {
  const targets = opts.targets ?? DEFAULT_CADENCE_TARGETS
  const base = {
    p_tenant_id: opts.tenantId,
    p_month: opts.month,
    p_as_of: opts.asOf,
    p_rep_target: targets.rep,
    p_manager_target: targets.area_manager,
  }
  let { data, error } = await supabase.rpc('rpt_cadence_scoreboard', { ...base, p_working_dows: opts.workingDays ?? [1, 2, 3, 4, 5] })
  if (error && /could not find the function|PGRST202/i.test(error.message || '')) {
    // Database still on v22 (streak counts Mon–Sat): run migration_v23_working_days.sql
    console.warn('[cadence] migration v23 not applied: streak still counts Saturdays. Run db/migrations/migration_v23_working_days.sql')
    ;({ data, error } = await supabase.rpc('rpt_cadence_scoreboard', base))
  }
  if (error) throw rpcError('rpt_cadence_scoreboard', error.message || String(error))
  return ((data ?? []) as CadenceScoreDbRow[]).map(mapCadenceScore)
}

// -----------------------------------------------------------------------------
// Home overview: scoreboard + pending count + names, in one parallel wave
// -----------------------------------------------------------------------------

export type CadenceEmployee = { id: string; name: string; role: string; manager_id: string | null; division: string | null; status?: string | null }

export type CadenceLeader = {
  employeeId: string
  name: string
  rank: number
  coverage: number
  streakDays: number
  points: number
  doctorsMet: number
  scopeDoctors: number
  isMe: boolean
}

export type CadenceRoleRollup = { role: CadenceRole; people: number; doctorsMet: number; scopeDoctors: number; pct: number }

export type CadenceOverview = {
  month: string
  monthLabel: string
  pace: MonthPace
  targets: CadenceTargets
  /** The viewer's own row (reps, area and division managers) */
  me: (RankedScore & {
    badge: CadenceBadge | null
    peers: number
    /** Visits this month's rule asks of this person (doctors in scope × role target) */
    targetVisits: number
    /** Visits short of an even pace through the month (0 = on pace) */
    visitsBehind: number
    /** Visits per remaining working day needed to close the month */
    perDayNeeded: number
  }) | null
  /** Coverage per role across the viewer's scope */
  roles: CadenceRoleRollup[]
  /** Top reps in the viewer's scope (rep viewers: reps of their division) */
  leaders: CadenceLeader[]
  /** Doctors in scope where any visitor is still short this month */
  pendingDoctors: number
  scopeDoctors: number
  /** Twice / once / not met for reps' doctors in scope (each rep's own visits) */
  counts: VisitCounts
}

export type VisitSplit = { total: number; twice: number; once: number; never: number }
/** What the Home visit card shows: visits this month and doctors met twice / once / not at all. */
export type VisitCounts = VisitSplit & {
  visits: number
  focus?: VisitSplit
  core?: VisitSplit
  nonPrescriber?: VisitSplit
  /** Doctors newly committed this month (from go-live), all classes / Focus only */
  newlyCommitted?: number
  focusNewlyCommitted?: number
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- query builder typing differs between typed and untyped clients
type FromClient = { from: (table: 'employees' | 'doctors') => any }

export async function loadCadenceOverview(
  supabase: RpcClient & FromClient,
  opts: {
    tenantId: string
    viewer: { id: string; role: string; division?: string | null }
    todayIST: string
    month?: string | null
    targets?: CadenceTargets
  }
): Promise<CadenceOverview> {
  const targets = opts.targets ?? DEFAULT_CADENCE_TARGETS
  const month = opts.month && /^\d{4}-\d{2}$/.test(opts.month) ? opts.month : monthKeyOf(opts.todayIST)
  const pace = monthPace(month, opts.todayIST, getWorkingDays(opts.tenantId))

  // Reps and executives have a scope that does not depend on the team list,
  // so their pending-count call joins the first parallel wave.
  const pendingFor = (assignedRepIds: string[] | null) => getDoctorCadencePage(supabase, {
    tenantId: opts.tenantId, month, assignedRepIds, lens: 'any', limit: 1, targets,
  })
  const earlyScope = cadenceScopeEmployeeIds(opts.viewer, [])
  const scopeKnownEarly = opts.viewer.role !== 'area_manager' && opts.viewer.role !== 'division_manager'

  const monthRange = monthRangeIST(month)
  const dailyTarget = getDailyVisitTarget(opts.tenantId)
  const pointsCfg = getGamificationPoints(opts.tenantId)
  // Points count only from the tenant's pointsCountFrom date (a points reset)
  const pointsWindow = pointsRange(monthRange, opts.tenantId)
  const commitRange = pointsWindow ? newlyCommittedRange(pointsWindow.startDate, pointsWindow.endDate, opts.tenantId) : null

  const [{ data: empData, error: empError }, rawScores, earlyPending, points] = await Promise.all([
    supabase.from('employees')
      .select('id, name, role, manager_id, division, status')
      .eq('tenant_id', opts.tenantId)
      .eq('status', 'active')
      .limit(1000),
    getCadenceScoreboard(supabase, { tenantId: opts.tenantId, month, asOf: pace.asOf, targets, workingDays: getWorkingDays(opts.tenantId) }),
    scopeKnownEarly ? pendingFor(earlyScope) : Promise.resolve(null),
    // Points inputs per person, computed in SQL: days at the daily target and doctors newly
    // committed (only from the go-live date; imported old dates are ignored)
    pointsWindow
      ? getPersonPoints(supabase, {
          tenantId: opts.tenantId, startISO: pointsWindow.startISO, endISO: pointsWindow.endISO, dailyTarget,
          commitStart: commitRange?.start ?? null, commitEnd: commitRange?.end ?? null,
        })
      : Promise.resolve(new Map<string, { targetDays: number; committedDoctors: number; visits: number }>()),
  ])
  const scores = rawScores.map(sc => ({
    ...sc,
    targetDays: points.get(sc.employeeId)?.targetDays || 0,
    committedDoctors: points.get(sc.employeeId)?.committedDoctors || 0,
    pointsVisits: points.get(sc.employeeId)?.visits || 0,
  }))
  if (empError) throw new Error(`Failed to load employees: ${empError.message}`)
  const employees = (empData ?? []) as CadenceEmployee[]
  const scopeIds = scopeKnownEarly ? earlyScope : cadenceScopeEmployeeIds(opts.viewer, employees)

  // Pending doctors in scope: a tiny call (limit 1) that only reads total_count
  const pendingPage = earlyPending ?? await pendingFor(scopeIds)

  const names = new Map(employees.map(e => [e.id, e.name]))
  const division = new Map(employees.map(e => [e.id, e.division]))
  const inScope = (id: string) => scopeIds === null || scopeIds.includes(id)

  // Leaderboard population: reps in scope; a rep competes with the reps of their division
  const repPool = scores.filter(s => s.role === 'rep' && (
    opts.viewer.role === 'rep'
      ? (division.get(s.employeeId) ?? null) === (opts.viewer.division ?? division.get(opts.viewer.id) ?? null)
      : inScope(s.employeeId)
  ))
  const rankedReps = rankScores(repPool, pointsCfg)

  let me: CadenceOverview['me'] = null
  if (isCadenceRole(opts.viewer.role)) {
    const peers = opts.viewer.role === 'rep'
      ? rankedReps
      : rankScores(scores.filter(s => s.role === opts.viewer.role), pointsCfg)
    const mine = peers.find(r => r.employeeId === opts.viewer.id)
    if (mine) {
      const roleTarget = targets[opts.viewer.role as CadenceRole]
      const targetVisits = mine.scopeDoctors * roleTarget
      me = {
        ...mine,
        badge: cadenceBadge(mine.coverage),
        peers: peers.length,
        targetVisits,
        visitsBehind: Math.max(0, expectedDoneByNow(targetVisits, pace) - mine.ownVisits),
        perDayNeeded: requiredDailyVisits(targetVisits - mine.ownVisits, pace),
      }
    }
  }

  const roles: CadenceRoleRollup[] = (['rep', 'area_manager', 'division_manager'] as CadenceRole[]).map(role => {
    const rows = scores.filter(s => s.role === role && inScope(s.employeeId) && s.scopeDoctors > 0)
    const doctorsMet = rows.reduce((a, r) => a + r.doctorsMet, 0)
    const scope = rows.reduce((a, r) => a + r.scopeDoctors, 0)
    return { role, people: rows.length, doctorsMet, scopeDoctors: scope, pct: scope ? Math.round((doctorsMet / scope) * 100) : 0 }
  }).filter(r => r.people > 0)

  const top = rankedReps.slice(0, 5)
  const meInReps = rankedReps.find(r => r.employeeId === opts.viewer.id)
  if (meInReps && !top.some(t => t.employeeId === meInReps.employeeId)) top.push(meInReps)

  const scopeDoctors = roles.find(r => r.role === 'rep')?.scopeDoctors
    ?? (me?.scopeDoctors ?? 0)

  return {
    month,
    monthLabel: new Date(`${month}-01T00:00:00Z`).toLocaleDateString('en-IN', { month: 'long', year: 'numeric', timeZone: 'UTC' }),
    pace,
    targets,
    me,
    roles,
    leaders: top.map(r => ({
      employeeId: r.employeeId,
      name: names.get(r.employeeId) ?? 'Unknown',
      rank: r.rank,
      coverage: r.coverage,
      streakDays: r.streakDays,
      points: r.points,
      doctorsMet: r.doctorsMet,
      scopeDoctors: r.scopeDoctors,
      isMe: r.employeeId === opts.viewer.id,
    })),
    pendingDoctors: pendingPage.total,
    scopeDoctors,
    counts: (() => {
      // Scoreboard rows of reps in scope: doctors_met = visited ≥ 2 times by that rep
      const reps = scores.filter(sc => sc.role === 'rep' && inScope(sc.employeeId))
      const total = reps.reduce((n, r) => n + r.scopeDoctors, 0)
      const twice = reps.reduce((n, r) => n + r.doctorsMet, 0)
      const visited = reps.reduce((n, r) => n + r.doctorsVisited, 0)
      const visits = scores.filter(sc => inScope(sc.employeeId)).reduce((n, r) => n + r.allVisits, 0)
      return { total, twice, once: visited - twice, never: total - visited, visits }
    })(),
  }
}

// -----------------------------------------------------------------------------
// Planner: who still owes visits this month, per doctor (only unmet doctors)
// -----------------------------------------------------------------------------

/**
 * Compact need code per doctor that is still short this month:
 * `${repVisitsStillNeeded}${areaManagerPending ? 1 : 0}${divisionManagerPending ? 1 : 0}`, e.g. "210".
 * Doctors that are fully covered are omitted. Pages of 1,000 (API row cap) run in parallel.
 */
export async function getCadenceNeedCodes(
  supabase: RpcClient,
  opts: { tenantId: string; month: string; assignedRepIds?: string[] | null; targets?: CadenceTargets }
): Promise<Record<string, string>> {
  const targets = opts.targets ?? DEFAULT_CADENCE_TARGETS
  const PAGE = 1000
  const base = { tenantId: opts.tenantId, month: opts.month, assignedRepIds: opts.assignedRepIds, lens: 'any' as const, targets }
  const first = await getDoctorCadencePage(supabase, { ...base, limit: PAGE, offset: 0 })
  const rest = first.total > PAGE
    ? await Promise.all(
        Array.from({ length: Math.ceil(first.total / PAGE) - 1 }, (_, i) =>
          getDoctorCadencePage(supabase, { ...base, limit: PAGE, offset: (i + 1) * PAGE }))
      )
    : []
  const out: Record<string, string> = {}
  for (const page of [first, ...rest]) {
    for (const d of page.rows) {
      const repNeed = d.repMet ? 0 : Math.max(0, Math.min(9, targets.rep - d.repVisits))
      out[d.doctorId] = `${repNeed}${d.amMet === false ? 1 : 0}${d.dmMet === false ? 1 : 0}`
    }
  }
  return out
}

export { needFromCode } from '@/lib/visitCadence'

// -----------------------------------------------------------------------------
// The viewer's own coverage (migration v36): doctors in their responsibility met twice / once / not met
// BY THE VIEWER, per classification. Rep: own doctors. Area manager: their reps' doctors.
// Division manager: their reps' and area managers' reps' doctors. One database call.
// -----------------------------------------------------------------------------
export async function loadMyCoverage(
  supabase: RpcClient,
  q: { tenantId: string; viewerId: string; role: string; startISO: string; endISO: string }
): Promise<Pick<VisitCounts, 'visits' | 'total' | 'twice' | 'once' | 'never' | 'focus' | 'core' | 'nonPrescriber'>> {
  const rows = await callRpc<{ cls: string; doctors: number; twice: number; once: number; never: number; visits: number }[]>(
    supabase, 'app_my_coverage',
    { p_tenant_id: q.tenantId, p_viewer_id: q.viewerId, p_role: q.role, p_month_start: q.startISO, p_month_end: q.endISO }
  )
  const split = (cls: string): VisitSplit => {
    const r = (rows || []).find(x => x.cls === cls)
    return { total: Number(r?.doctors) || 0, twice: Number(r?.twice) || 0, once: Number(r?.once) || 0, never: Number(r?.never) || 0 }
  }
  const focus = split('focus'), core = split('core'), nonPrescriber = split('non_prescriber')
  const add = (k: keyof VisitSplit) => focus[k] + core[k] + nonPrescriber[k]
  return {
    visits: (rows || []).reduce((n, r) => n + (Number(r.visits) || 0), 0),
    total: add('total'), twice: add('twice'), once: add('once'), never: add('never'),
    focus, core, nonPrescriber,
  }
}

// -----------------------------------------------------------------------------
// Vacant positions (migration v36): reps who were offboarded but still hold active doctors.
// -----------------------------------------------------------------------------
export type VacantPosition = {
  employeeId: string
  /** Previous rep (kept for reference; shown as VACANT) */
  name: string
  headquarters: string
  division: string
  managerName: string | null
  doctors: number
  focus: number
  core: number
  nonPrescriber: number
  /** Doctors visited this month by anyone */
  visited: number
}

export async function loadVacantPositions(
  supabase: RpcClient,
  q: { tenantId: string; viewerId: string; role: string; startISO: string; endISO: string }
): Promise<VacantPosition[]> {
  const rows = await callRpc<{
    employee_id: string; name: string; headquarters: string; division: string; manager_name: string | null
    doctors: number; focus: number; core: number; non_prescriber: number; visited: number
  }[]>(supabase, 'app_vacant_positions', {
    p_tenant_id: q.tenantId, p_viewer_id: q.viewerId, p_role: q.role, p_month_start: q.startISO, p_month_end: q.endISO,
  })
  return (rows || []).map(r => ({
    employeeId: r.employee_id, name: r.name, headquarters: r.headquarters, division: r.division, managerName: r.manager_name,
    doctors: Number(r.doctors) || 0, focus: Number(r.focus) || 0, core: Number(r.core) || 0,
    nonPrescriber: Number(r.non_prescriber) || 0, visited: Number(r.visited) || 0,
  }))
}
