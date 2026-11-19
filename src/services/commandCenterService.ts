// src/services/commandCenterService.ts
// =============================================================================
// Home (reps, area managers, division managers) and the rep drill-down.
// Filters, search, sort and page come from the URL; the database returns only the
// visible page (migration v25: app_doctor_page / app_team_roster). Nothing is
// filtered in the browser.
// =============================================================================
import { createClient } from '@/lib/supabase/server'
import type { Doctor, DoctorClassification, Product } from '@/types/database'
import { getActiveProducts } from '@/services/productService'
import { DEFAULT_TENANT_ID, getTenantConfig, newlyCommittedRange } from '@/lib/config/tenant'
import { addMonths, currentMonthKeyIST, isMonthKey, monthRangeIST, todayISTStr } from '@/lib/dates'
import { getDoctorPage, getTeamRoster, getTeamScope, type DoctorPageRow, type RosterRow } from '@/services/screenData'

export const HOME_PAGE_SIZE = 20

export interface MeetingDoctorRecord {
  doctorId: string
  doctorName: string
  specialty: string
  clinicName: string
  city: string
  headquarter: string
  division: string
  classification: DoctorClassification
  prescribingStatus: 'committed' | 'partially_committed' | 'uncommitted'
  isCommitted: boolean
  /** IST date the doctor became committed (null if not committed) */
  convertedDate: string | null
  repName: string
  repId: string
  areaManagerName: string
  areaManagerId: string
  targetVisits: number
  /** Distinct IST days visited in the period by the viewer's team */
  actualVisits: number
  allVisitDates: string[]
  latestVisitDate: string | null
  /** Days since the last visit by anyone; null when never visited */
  daysSinceLastVisit: number | null
  isOverdue: boolean
  monthSales: number
  /** Full doctor record for the details / log-visit modals */
  doctor: Doctor
}

/** One row of the team table (same fields as before, from app_team_roster) */
export type RepPerformanceSummary = RosterRow & {
  /** Visits by this person in the period (any doctor) */
  callsDone: number
}

/** Twice / once / never split of doctors by visit count (visits ≥ 2 count as twice). */
export function splitByVisits(doctorIds: string[], visitsByDoctor: Map<string, number>) {
  let twice = 0, once = 0, never = 0
  for (const id of doctorIds) {
    const n = visitsByDoctor.get(id) || 0
    if (n >= 2) twice++
    else if (n === 1) once++
    else never++
  }
  return { twice, once, never }
}

export type HomeStatus = 'ALL' | 'committed' | 'visited' | 'pending' | 'overdue'
export type HomeClassification = 'ALL' | 'focus' | 'core' | 'non_prescriber'
import { defaultHomeSort, type HomeSort } from '@/lib/homeSort'
export type { HomeSort }

export type HomeParams = {
  month: string
  div: string
  mgr: string
  rep: string
  cls: HomeClassification
  status: HomeStatus
  q: string
  sort: HomeSort
  page: number
}

export interface CommandCenterData {
  params: HomeParams
  selectedMonth: string
  userRole: string
  /** 'team' = team table (managers, no rep picked); 'doctors' = doctor pool */
  view: 'team' | 'doctors'
  pageSize: number
  doctors: { total: number; overdue: number; filteredVisits: number; filteredCommittedVisits: number; rows: MeetingDoctorRecord[] }
  team: { total: number; rows: RepPerformanceSummary[] }
  /** Whole team, unfiltered (Home visit card totals) */
  teamAll: RepPerformanceSummary[]
  /** Hierarchy scope of the doctor view: doctors, visits, committed, sales, todayVisits */
  summary: { doctors: number; visits: number; committed: number; sales: number; todayVisits: number }
  // Dropdown lists (the viewer's team only)
  availableDivisions: string[]
  availableAreaManagers: { id: string; name: string; headquarters: string | null; division: string }[]
  availableReps: { id: string; name: string; headquarter: string; division: string; manager_id: string | null }[]
  availableMonths: { id: string; label: string }[]
  products: Product[]
}

const STATUSES: HomeStatus[] = ['ALL', 'committed', 'visited', 'pending', 'overdue']
const CLASSES: HomeClassification[] = ['ALL', 'focus', 'core', 'non_prescriber']
const SORTS: HomeSort[] = ['never_desc', 'calls_desc', 'name_asc', 'sales_desc', 'sales_asc']
const UUID = /^[0-9a-f-]{36}$/i

/** Reads and validates Home filters from the URL. */
export function parseHomeParams(sp: Record<string, string | undefined>, role?: string | null, viewingOneRep = false): HomeParams {
  const pick = <T extends string>(v: string | undefined, list: T[], d: T): T => (list.includes(v as T) ? (v as T) : d)
  const month = sp.month === 'all_time' || isMonthKey(sp.month) ? (sp.month as string) : currentMonthKeyIST()
  return {
    month,
    div: sp.div && sp.div.length <= 60 ? sp.div : 'ALL',
    mgr: sp.mgr && UUID.test(sp.mgr) ? sp.mgr : 'ALL',
    rep: sp.rep && UUID.test(sp.rep) ? sp.rep : 'ALL',
    cls: pick(sp.cls, CLASSES, 'ALL'),
    status: pick(sp.status, STATUSES, 'ALL'),
    q: (sp.q || '').slice(0, 80),
    sort: pick(sp.sort, SORTS, defaultHomeSort(role, viewingOneRep)),
    page: Math.max(1, parseInt(sp.page || '1', 10) || 1),
  }
}

function toMeeting(r: DoctorPageRow): MeetingDoctorRecord {
  const d = r.doc
  return {
    doctorId: d.id,
    doctorName: d.name,
    specialty: d.specialty || 'General',
    clinicName: d.clinic_name || 'Clinic',
    city: d.city || 'City',
    headquarter: r.headquarter,
    division: r.division || '',
    classification: r.classification,
    prescribingStatus: r.prescribing,
    isCommitted: r.isCommitted,
    convertedDate: d.converted_date || null,
    repName: r.repName || 'Unassigned',
    repId: d.assigned_rep_id || '',
    areaManagerName: r.managerName || 'Direct',
    areaManagerId: r.managerId || '',
    targetVisits: 2,
    actualVisits: r.monthVisits,
    allVisitDates: r.monthVisitDays,
    latestVisitDate: r.lastVisit,
    daysSinceLastVisit: r.lastVisit ? r.daysSince : null,
    isOverdue: r.isOverdue,
    monthSales: Math.round(r.monthSales),
    doctor: d,
  }
}

const toSummary = (r: RosterRow): RepPerformanceSummary => ({ ...r, callsDone: r.ownVisits })

/** Month window for a month key ('all_time' = no window). */
export function homeWindow(month: string, tenantId: string) {
  if (month === 'all_time' || !isMonthKey(month)) {
    return { startISO: null, endISO: null, startDate: null, endDate: null, commit: newlyCommittedRange('2000-01-01', todayISTStr(), tenantId) }
  }
  const r = monthRangeIST(month)
  return { startISO: r.startISO, endISO: r.endISO, startDate: r.startDate, endDate: r.endDate, commit: newlyCommittedRange(r.startDate, r.endDate, tenantId) }
}

export async function getCommandCenterData(options: {
  params: HomeParams
  userRole: string
  userProfileId: string
  userDivision?: string
  userTenantId?: string | null
  /** Drill-down to one rep (CEO / manager). Ignored when outside the viewer's team. */
  focusRepId?: string
}): Promise<CommandCenterData> {
  const supabase = await createClient()
  const tenantId = options.userTenantId || DEFAULT_TENANT_ID
  const p = options.params
  const role = options.userRole
  const win = homeWindow(p.month, tenantId)
  const today = todayISTStr()

  // Team (one SQL definition for every screen); drill-down narrows it to one person
  const teamScope = await getTeamScope(supabase, tenantId, options.userProfileId, role)
  const focusRepId = options.focusRepId && UUID.test(options.focusRepId) && (!teamScope || teamScope.includes(options.focusRepId))
    ? options.focusRepId : null
  const doctorScope = focusRepId ? [focusRepId] : teamScope

  const rep = role === 'rep' ? 'ALL' : (focusRepId ?? p.rep)
  const view: 'team' | 'doctors' = role !== 'rep' && rep === 'ALL' ? 'team' : 'doctors'
  const offset = (p.page - 1) * HOME_PAGE_SIZE
  const rosterBase = {
    tenantId, viewerId: options.userProfileId, role, focusId: focusRepId,
    monthStartISO: win.startISO, monthEndISO: win.endISO, salesStart: win.startDate, salesEnd: win.endDate,
    commitStart: win.commit?.start ?? null, commitEnd: win.commit?.end ?? null,
  }

  const empQuery = supabase.from('employees')
    .select('id, name, role, division, headquarters, manager_id')
    .eq('tenant_id', tenantId).eq('status', 'active').order('name')
  const [teamAllRes, teamPage, doctorPage, employeesRes, products] = await Promise.all([
    getTeamRoster(supabase, { ...rosterBase, limit: 1000 }),
    view === 'team'
      ? getTeamRoster(supabase, { ...rosterBase, division: p.div, managerId: p.mgr, search: p.q, sort: p.sort === 'name_asc' ? 'name' : p.sort, limit: HOME_PAGE_SIZE, offset })
      : Promise.resolve(null),
    view === 'doctors'
      ? getDoctorPage(supabase, {
          tenantId, scopeRepIds: doctorScope, visitorIds: doctorScope,
          monthStartISO: win.startISO, monthEndISO: win.endISO, salesStart: win.startDate, salesEnd: win.endDate,
          todayIST: today, division: p.div, managerId: p.mgr, repId: rep,
          classification: p.cls, status: p.status, search: p.q,
          sort: p.sort === 'name_asc' ? 'name' : p.sort, limit: HOME_PAGE_SIZE, offset,
        })
      : Promise.resolve(null),
    teamScope ? empQuery.in('id', teamScope) : empQuery,
    getActiveProducts(role === 'ceo' || role === 'admin' ? undefined : options.userDivision, tenantId),
  ])
  if (employeesRes.error) throw new Error(`Failed to load team: ${employeesRes.error.message}`)
  const team = (employeesRes.data ?? []).map(e => ({ ...e, territory: (e as any).headquarters })) as { id: string; name: string; role: string; division: string | null; headquarters?: string | null; territory: string | null; manager_id: string | null }[]
  const defaultDivision = getTenantConfig(tenantId).settings.defaultDivision

  const availableMonths: { id: string; label: string }[] = [{ id: 'all_time', label: 'All Time' }]
  for (let i = 0; i < 12; i++) {
    const id = addMonths(currentMonthKeyIST(), -i)
    availableMonths.push({ id, label: new Date(`${id}-01T00:00:00Z`).toLocaleString('en-US', { month: 'long', year: 'numeric', timeZone: 'UTC' }) })
  }

  return {
    params: { ...p, rep },
    selectedMonth: p.month,
    userRole: role,
    view,
    pageSize: HOME_PAGE_SIZE,
    doctors: doctorPage
      ? { total: doctorPage.total, overdue: doctorPage.overdue, filteredVisits: doctorPage.filteredVisits, filteredCommittedVisits: doctorPage.filteredCommittedVisits, rows: doctorPage.rows.map(toMeeting) }
      : { total: 0, overdue: 0, filteredVisits: 0, filteredCommittedVisits: 0, rows: [] },
    team: teamPage ? { total: teamPage.total, rows: teamPage.rows.map(toSummary) } : { total: 0, rows: [] },
    teamAll: teamAllRes.rows.map(toSummary),
    summary: doctorPage
      ? { doctors: doctorPage.summary.doctors, visits: doctorPage.summary.visits, committed: doctorPage.summary.committed, sales: doctorPage.summary.sales, todayVisits: doctorPage.summary.todayVisits }
      : { doctors: 0, visits: 0, committed: 0, sales: 0, todayVisits: 0 },
    availableDivisions: Array.from(new Set(team.map(e => e.division || defaultDivision).filter(Boolean) as string[])).sort(),
    availableAreaManagers: team
      .filter(e => e.role === 'area_manager' || e.role === 'division_manager')
      .map(e => ({ id: e.id, name: e.name, headquarters: e.headquarters ?? null, division: e.division || defaultDivision })),
    availableReps: teamAllRes.rows
      .map(r => ({ id: r.repId, name: r.repName, headquarter: r.headquarter, division: r.division, manager_id: r.managerId }))
      .sort((a, b) => a.name.localeCompare(b.name)),
    availableMonths,
    products: (products || []) as Product[],
  }
}
