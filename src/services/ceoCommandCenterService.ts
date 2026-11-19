// src/services/ceoCommandCenterService.ts
// =============================================================================
// CEO Command Center: one table of people (rep / area manager / division manager)
// with headquarters, doctors by classification and commitment, visits, and doctors
// met by classification. Everything else on the screen is a sum of those rows, so a
// total and its breakdown can never disagree.
//
// People come from ONE SQL function, app_ceo_people (migration v36). Charts and the
// sales tile are totals computed in SQL (migration v25). One parallel wave; nothing
// is paged through by the app.
// =============================================================================

import { createClient } from '@/lib/supabase/server'
import { addDays, addMonths, istDayEnd, istDayStart, monthRangeIST } from '@/lib/dates'
import { getTenantDivisions, newlyCommittedRange } from '@/lib/config/tenant'
import { callRpc, callRpcAll, getSecondaryTotals, getTeamScope, getVisitsByDayRole } from '@/services/screenData'
import { TREND_WEEKS_BACK, type DailyRepCount } from '@/components/dashboard/trendConfig'

export type CeoRole = 'rep' | 'area_manager' | 'division_manager'

/** Doctor counts shared by a person row, a division row and the page totals. */
export type CeoCounts = {
  /** Doctors this person (or division) is responsible for */
  doctors: number
  focus: number
  core: number
  nonPrescriber: number
  committed: number
  partial: number
  uncommitted: number
  visits: number
  /** Doctors visited twice or more / exactly once / not at all by the person, this month */
  twice: number
  once: number
  notMet: number
  focusTwice: number
  focusOnce: number
  coreTwice: number
  coreOnce: number
  npTwice: number
  npOnce: number
  newlyCommitted: number
  focusNewlyCommitted: number
}

export type CeoPersonRow = CeoCounts & {
  id: string
  name: string
  role: CeoRole
  division: string
  headquarters: string
  /** Offboarded rep who still holds active doctors: shown as VACANT until someone takes them over */
  vacant: boolean
}

/** One row per division, summed from that division's reps */
export type CeoDivisionRow = CeoCounts & { division: string; reps: number }

export type CeoCommitment = {
  id: string
  name: string
  classification: string
  specialty: string | null
  division: string | null
  repName: string
  repHeadquarters: string
  convertedDate: string
}

export type CeoCommandCenterData = {
  month: string
  monthLabel: string
  months: { id: string; label: string }[]
  divisions: string[]
  division: string | null
  /** Sum of the rep rows (each doctor counted once), plus visits by role */
  totals: CeoCounts & {
    visitsByRole: Record<CeoRole, number>
    secondary: { sec: number; fo: number; total: number; foPct: number }
  }
  monthly: { month: string; label: string; visits: number }[]
  divisionRows: CeoDivisionRow[]
  people: CeoPersonRow[]
  /** The same people and counts for the current Monday–Sunday week (IST): visits and doctors visited this week */
  week: { label: string; start: string; end: string; people: CeoPersonRow[]; divisionRows: CeoDivisionRow[]; totals: CeoCounts }
  commitments: { rows: CeoCommitment[]; total: number; page: number; pageSize: number }
  /** First date commitments count from (go-live) */
  commitmentsFrom: string | null
  dailyRepCounts: DailyRepCount[]
  employees: { id: string; name: string; role: string; division: string | null; headquarters: string | null }[]
}

type PeopleRpcRow = {
  employee_id: string; name: string; role: string; division: string; headquarters: string; vacant?: boolean
  doctors: number; focus: number; core: number; non_prescriber: number
  committed: number; partial: number; uncommitted: number
  visits: number; met_twice: number; met_once: number
  focus_twice: number; focus_once: number; core_twice: number; core_once: number; np_twice: number; np_once: number
  newly_committed: number; focus_newly_committed: number
}

const ROLES: CeoRole[] = ['rep', 'area_manager', 'division_manager']

const COUNT_KEYS: (keyof CeoCounts)[] = [
  'doctors', 'focus', 'core', 'nonPrescriber', 'committed', 'partial', 'uncommitted', 'visits',
  'twice', 'once', 'notMet', 'focusTwice', 'focusOnce', 'coreTwice', 'coreOnce', 'npTwice', 'npOnce',
  'newlyCommitted', 'focusNewlyCommitted',
]

/** Add up the count columns of several rows. */
export function sumCounts(rows: CeoCounts[]): CeoCounts {
  const out = Object.fromEntries(COUNT_KEYS.map(k => [k, 0])) as CeoCounts
  for (const r of rows) for (const k of COUNT_KEYS) out[k] += r[k]
  return out
}

function toPerson(r: PeopleRpcRow): CeoPersonRow {
  const n = (v: number) => Number(v) || 0
  const doctors = n(r.doctors), twice = n(r.met_twice), once = n(r.met_once)
  return {
    id: r.employee_id, name: r.vacant ? 'VACANT' : r.name, role: r.role as CeoRole, division: r.division, headquarters: r.headquarters || '',
    vacant: Boolean(r.vacant),
    doctors, focus: n(r.focus), core: n(r.core), nonPrescriber: n(r.non_prescriber),
    committed: n(r.committed), partial: n(r.partial), uncommitted: n(r.uncommitted),
    visits: n(r.visits), twice, once, notMet: Math.max(0, doctors - twice - once),
    focusTwice: n(r.focus_twice), focusOnce: n(r.focus_once), coreTwice: n(r.core_twice), coreOnce: n(r.core_once),
    npTwice: n(r.np_twice), npOnce: n(r.np_once),
    newlyCommitted: n(r.newly_committed), focusNewlyCommitted: n(r.focus_newly_committed),
  }
}

/** Division, then people in post, then vacant positions at the bottom of the division; headquarters and name within each. */
export const byDivisionThenVacantLast = (a: CeoPersonRow, b: CeoPersonRow) =>
  a.division.localeCompare(b.division) || Number(a.vacant) - Number(b.vacant) || a.headquarters.localeCompare(b.headquarters) || a.name.localeCompare(b.name)

export async function loadCeoCommandCenter(opts: {
  tenantId: string
  month: string
  division: string | null
  todayIST: string
  commitPage: number
}): Promise<CeoCommandCenterData> {
  const supabase = await createClient()
  const { tenantId, month, division, todayIST } = opts
  const range = monthRangeIST(month)
  const trendFrom = addMonths(month, -5)
  const trendRange = { startISO: monthRangeIST(trendFrom).startISO, endISO: range.endISO }
  const commitRange = newlyCommittedRange(range.startDate, range.endDate, tenantId)
  const pageSize = 10

  const commitmentsQuery = () => {
    let q = supabase.from('doctors')
      .select('id, name, classification, specialty, division, assigned_rep_id, converted_date', { count: 'exact' })
      .eq('tenant_id', tenantId)
      .eq('status', 'active')
      .gte('converted_date', commitRange!.start)
      .lte('converted_date', commitRange!.end)
      .order('converted_date', { ascending: false })
      .order('name', { ascending: true })
    if (division) q = q.eq('division', division)
    return q.range((opts.commitPage - 1) * pageSize, opts.commitPage * pageSize - 1)
  }

  // Only the weeks the weekly trend can show (8 weeks back) or the selected month, whichever starts earlier
  const eightWeeksAgoIST = `${addDays(todayIST, -7 * (TREND_WEEKS_BACK + 1))}T00:00:00.000+05:30`
  const dailyRepStartISO = range.startISO < eightWeeksAgoIST ? range.startISO : eightWeeksAgoIST
  const dailyRepEndISO = todayIST > range.endDate ? `${addDays(todayIST, 7)}T23:59:59.999+05:30` : range.endISO

  // Current Monday–Sunday week (IST): the weekly view is the same table counted over these seven days
  const dow = new Date(`${todayIST}T00:00:00Z`).getUTCDay()
  const weekStart = addDays(todayIST, dow === 0 ? -6 : 1 - dow)
  const weekEnd = addDays(weekStart, 6)

  const [peopleRows, weekRows, employeesRes, daily, secTotals, commitRes, dailyRepRes] = await Promise.all([
    callRpc<PeopleRpcRow[]>(supabase, 'app_ceo_people', {
      p_tenant_id: tenantId, p_month_start: range.startISO, p_month_end: range.endISO,
      p_commit_start: commitRange?.start ?? null, p_commit_end: commitRange?.end ?? null,
    }),
    callRpc<PeopleRpcRow[]>(supabase, 'app_ceo_people', {
      p_tenant_id: tenantId, p_month_start: istDayStart(weekStart), p_month_end: istDayEnd(weekEnd),
    }),
    supabase.from('employees').select('id, name, role, division, headquarters').eq('tenant_id', tenantId).eq('status', 'active').limit(1000),
    // Visits per IST day and role for 6 months: monthly trend
    getVisitsByDayRole(supabase, { tenantId, startISO: trendRange.startISO, endISO: trendRange.endISO, division }),
    getSecondaryTotals(supabase, { tenantId, month, division }),
    commitRange ? commitmentsQuery() : Promise.resolve({ data: [], count: 0, error: null }),
    callRpcAll<DailyRepCount>(supabase, 'rpt_daily_rep_counts', {
      p_tenant_id: tenantId, p_start: dailyRepStartISO, p_end: dailyRepEndISO,
    }),
  ])
  if (employeesRes.error) throw new Error(`Failed to load employees: ${employeesRes.error.message}`)
  if (commitRes.error) throw new Error(`Failed to load commitments: ${commitRes.error.message}`)

  const employees = (employeesRes.data ?? []) as CeoCommandCenterData['employees']
  const emp = new Map(employees.map(e => [e.id, e]))
  const inDivision = (d: string) => !division || d.toLowerCase() === division.toLowerCase()

  // ── People (division, then vacant positions last, then headquarters, then name) ──
  const toPeople = (rows: PeopleRpcRow[]) => (rows || [])
    .filter(r => (ROLES as string[]).includes(r.role) && inDivision(r.division))
    .map(toPerson)
    .sort(byDivisionThenVacantLast)
  const people = toPeople(peopleRows)
  const reps = people.filter(p => p.role === 'rep')

  // ── Divisions: sum of each division's reps (every doctor counted once) ──
  const divisions = Array.from(new Set([...getTenantDivisions(tenantId), ...employees.map(e => e.division).filter(Boolean) as string[]]))
  const divisionRowsOf = (repRows: CeoPersonRow[]): CeoDivisionRow[] => divisions
    .filter(d => inDivision(d))
    .map(d => {
      const rows = repRows.filter(p => p.division.toLowerCase() === d.toLowerCase())
      return { division: d, reps: rows.filter(r => !r.vacant).length, ...sumCounts(rows) }
    })
    .filter(r => r.reps > 0 || r.doctors > 0)
  const divisionRows = divisionRowsOf(reps)
  const weekPeople = toPeople(weekRows)
  const weekReps = weekPeople.filter(p => p.role === 'rep')
  const fmtDay = (s: string) => new Date(`${s}T00:00:00Z`).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', timeZone: 'UTC' })

  // ── Six-month trend (visits per month from SQL; already filtered by division) ──
  const monthMap = new Map<string, number>()
  for (const r of daily) {
    const key = String(r.visit_day).slice(0, 7)
    monthMap.set(key, (monthMap.get(key) || 0) + r.visits)
  }
  const monthly = Array.from({ length: 6 }, (_, i) => {
    const mk = addMonths(trendFrom, i)
    return {
      month: mk,
      label: new Date(`${mk}-01T00:00:00Z`).toLocaleDateString('en-IN', { month: 'short', timeZone: 'UTC' }),
      visits: monthMap.get(mk) || 0,
    }
  })

  const visitsOf = (role: CeoRole) => people.filter(p => p.role === role).reduce((n, p) => n + p.visits, 0)
  const { sec, fo, total } = secTotals

  const commitData = (commitRes.data ?? []) as { id: string; name: string; classification: string | null; specialty: string | null; division: string | null; assigned_rep_id: string | null; converted_date: string }[]

  const months = Array.from({ length: 12 }, (_, i) => {
    const id = addMonths(todayIST.slice(0, 7), -i)
    return { id, label: new Date(`${id}-01T00:00:00Z`).toLocaleDateString('en-IN', { month: 'long', year: 'numeric', timeZone: 'UTC' }) }
  })

  return {
    month,
    monthLabel: new Date(`${month}-01T00:00:00Z`).toLocaleDateString('en-IN', { month: 'long', year: 'numeric', timeZone: 'UTC' }),
    months,
    divisions,
    division,
    totals: {
      ...sumCounts(reps),
      visitsByRole: { rep: visitsOf('rep'), area_manager: visitsOf('area_manager'), division_manager: visitsOf('division_manager') },
      secondary: { sec, fo, total, foPct: sec > 0 ? (fo / sec) * 100 : 0 },
    },
    monthly,
    divisionRows,
    people,
    week: { label: `${fmtDay(weekStart)} – ${fmtDay(weekEnd)}`, start: weekStart, end: weekEnd, people: weekPeople, divisionRows: divisionRowsOf(weekReps), totals: sumCounts(weekReps) },
    commitments: {
      rows: commitData.map(d => {
        const rep = d.assigned_rep_id ? emp.get(d.assigned_rep_id) : undefined
        return {
          id: d.id, name: d.name, classification: d.classification || 'focus', specialty: d.specialty, division: d.division,
          repName: rep?.name || 'Unassigned', repHeadquarters: rep?.headquarters || '', convertedDate: d.converted_date,
        }
      }),
      total: commitRes.count ?? 0,
      page: opts.commitPage,
      pageSize,
    },
    commitmentsFrom: commitRange?.start ?? null,
    dailyRepCounts: dailyRepRes || [],
    employees,
  }
}

// -----------------------------------------------------------------------------
// A manager's visits, headquarters wise (loaded on click)
// -----------------------------------------------------------------------------
export type ManagerHqRow = {
  repId: string
  repName: string
  headquarters: string
  doctors: number
  /** Doctors of this rep the manager visited in the month */
  met: number
  visits: number
  /** Dates with at least one manager visit in this headquarters */
  daysWorked: number
  lastVisit: string | null
}

export async function loadManagerHqVisits(opts: { tenantId: string; managerId: string; month: string }): Promise<ManagerHqRow[]> {
  const supabase = await createClient()
  const range = monthRangeIST(opts.month)
  const rows = await callRpc<{ rep_id: string; rep_name: string; headquarters: string; doctors: number; met: number; visits: number; days_worked: number; last_visit: string | null }[]>(
    supabase, 'app_manager_hq_visits',
    { p_tenant_id: opts.tenantId, p_manager_id: opts.managerId, p_month_start: range.startISO, p_month_end: range.endISO }
  )
  return (rows || []).map(r => ({
    repId: r.rep_id, repName: r.rep_name, headquarters: r.headquarters || '', doctors: Number(r.doctors) || 0,
    met: Number(r.met) || 0, visits: Number(r.visits) || 0, daysWorked: Number(r.days_worked) || 0, lastVisit: r.last_visit,
  }))
}

// -----------------------------------------------------------------------------
// "My team" for an area / division manager: the same people rows as the CEO table, limited to the
// manager's own team (their area managers, reps, offboarded reps who still hold doctors, and themselves).
// Two division managers of one division get different teams. Loaded with the manager Home.
// -----------------------------------------------------------------------------
export async function loadTeamPeople(opts: {
  tenantId: string
  viewerId: string
  role: string
  month: string
}): Promise<{ month: string; monthLabel: string; people: CeoPersonRow[] }> {
  const supabase = await createClient()
  const range = monthRangeIST(opts.month)
  const commitRange = newlyCommittedRange(range.startDate, range.endDate, opts.tenantId)
  const [rows, team] = await Promise.all([
    callRpc<PeopleRpcRow[]>(supabase, 'app_ceo_people', {
      p_tenant_id: opts.tenantId, p_month_start: range.startISO, p_month_end: range.endISO,
      p_commit_start: commitRange?.start ?? null, p_commit_end: commitRange?.end ?? null,
    }),
    getTeamScope(supabase, opts.tenantId, opts.viewerId, opts.role),
  ])
  const inTeam = (id: string) => !team || team.includes(id)
  const people = (rows || [])
    .filter(r => (ROLES as string[]).includes(r.role) && inTeam(r.employee_id) && r.employee_id !== opts.viewerId)
    .map(toPerson)
    .sort(byDivisionThenVacantLast)
  return {
    month: opts.month,
    monthLabel: new Date(`${opts.month}-01T00:00:00Z`).toLocaleDateString('en-IN', { month: 'long', year: 'numeric', timeZone: 'UTC' }),
    people,
  }
}
