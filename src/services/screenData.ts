// src/services/screenData.ts
// =============================================================================
// One database call per screen (migration v25). Filtering, counting, sorting and
// paging happen in SQL; the browser only receives the rows it shows plus totals.
//
// Rule for new screens: never load a whole table "to filter in the browser".
// Add a parameter to the SQL function instead.
// =============================================================================

import type { Doctor, RepOption } from '@/types/database'
import { DEFAULT_CLASSIFICATION_CADENCE_DAYS, getOverdueDays, getTenantConfig } from '@/lib/config/tenant'
import { employeeLabel } from '@/lib/utils'

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- typed and untyped Supabase clients both call rpc()
type RpcClient = { rpc: (...args: any[]) => any }

const MIGRATION_HINT =
  'Database migration v25 (db/migrations/migration_v25_server_side_screens.sql) has not been applied to this database.'

/** Calls one SQL function and returns its data, or throws a readable error. */
export async function callRpc<T>(supabase: RpcClient, fn: string, args: Record<string, unknown>): Promise<T> {
  const clean: Record<string, unknown> = {}
  for (const [k, v] of Object.entries(args)) if (v !== undefined) clean[k] = v
  const { data, error } = await supabase.rpc(fn, clean)
  if (error) {
    const message = error.message || String(error)
    if (/could not find the function|PGRST202|does not exist/i.test(message)) throw new Error(`${MIGRATION_HINT} (${fn})`)
    throw new Error(`${fn}: ${message}`)
  }
  return data as T
}

/** Calls an SQL function that returns an array with pagination, paging through all rows beyond Supabase's 1000-row limit. */
export async function callRpcAll<T>(supabase: RpcClient, fn: string, args: Record<string, unknown>): Promise<T[]> {
  const clean: Record<string, unknown> = {}
  for (const [k, v] of Object.entries(args)) if (v !== undefined) clean[k] = v
  const all: T[] = []
  let from = 0
  const limit = 1000
  while (true) {
    const { data, error } = await supabase.rpc(fn, clean).range(from, from + limit - 1)
    if (error) {
      const message = error.message || String(error)
      if (/could not find the function|PGRST202|does not exist/i.test(message)) throw new Error(`${MIGRATION_HINT} (${fn})`)
      throw new Error(`${fn}: ${message}`)
    }
    const rows = (data || []) as T[]
    all.push(...rows)
    if (rows.length < limit) break
    from += limit
  }
  return all
}

const blank = (v: string | null | undefined) => (v && v !== 'ALL' ? v : null)

// -----------------------------------------------------------------------------
// Team scope (same rule as getTeamMemberIds): null = whole tenant
// -----------------------------------------------------------------------------
export async function getTeamScope(supabase: RpcClient, tenantId: string, viewerId: string, role: string): Promise<string[] | null> {
  return callRpc<string[] | null>(supabase, 'app_team_scope', { p_tenant_id: tenantId, p_viewer_id: viewerId, p_role: role })
}

/**
 * Reps in scope for filter dropdowns and pickers (CEO, managers):
 * returns active reps PLUS vacant reps (inactive reps who still hold active doctors).
 * Vacant reps have their name set to 'VACANT'.
 */
export async function getRepsInScope(
  // eslint-disable-next-line @typescript-eslint/no-explicit-any -- typed or untyped Supabase client
  supabase: any,
  options: {
    tenantId: string
    scope?: string[] | null
    division?: string | null
  }
): Promise<RepOption[]> {
  let q = supabase
    .from('employees')
    .select('id, name, employee_id, division, manager_id, role, status, headquarters, phone')
    .eq('tenant_id', options.tenantId)
    .eq('role', 'rep')
  if (options.scope) {
    q = q.in('id', options.scope)
  } else if (options.division && options.division !== 'ALL') {
    q = q.ilike('division', options.division)
  }

  const { data: allReps, error } = await q
  if (error || !allReps) return []

  const typedReps = allReps as RepOption[]
  const inactiveReps = typedReps.filter(r => r.status !== 'active')
  if (inactiveReps.length === 0) {
    return typedReps.sort((a, b) => (a.name || '').localeCompare(b.name || ''))
  }

  const { data: activeDocs } = await supabase
    .from('doctors')
    .select('assigned_rep_id')
    .eq('tenant_id', options.tenantId)
    .eq('status', 'active')
    .in('assigned_rep_id', inactiveReps.map(r => r.id))

  const activeRepIdsWithDoctors = new Set(
    (activeDocs || []).map((d: { assigned_rep_id: string | null }) => d.assigned_rep_id)
  )

  const filtered = typedReps
    .filter(r => r.status === 'active' || activeRepIdsWithDoctors.has(r.id))
    .map(r => (r.status !== 'active' ? { ...r, name: 'VACANT' } : r))
    .sort((a, b) => {
      const la = employeeLabel(a)
      const lb = employeeLabel(b)
      return la.localeCompare(lb)
    })

  return filtered
}

// -----------------------------------------------------------------------------
// Doctor page: Home doctor pool, rep drill-down, My Doctors
// -----------------------------------------------------------------------------
export type DoctorPageRow = {
  doc: Doctor
  headquarter: string
  division: string | null
  classification: 'focus' | 'core' | 'non_prescriber'
  prescribing: 'committed' | 'partially_committed' | 'uncommitted'
  isCommitted: boolean
  repName: string | null
  managerId: string | null
  managerName: string | null
  monthVisitDays: string[]
  monthVisits: number
  monthSales: number
  lastVisit: string | null
  daysSince: number | null
  isOverdue: boolean
}

export type DoctorPage = {
  total: number
  /** Overdue doctors with every filter except the status filter (equals the Overdue list) */
  overdue: number
  filteredVisits: number
  filteredCommittedVisits: number
  summary: { doctors: number; visits: number; committed: number; sales: number; todayVisits: number; focus: number }
  rows: DoctorPageRow[]
}

export type DoctorPageQuery = {
  tenantId: string
  scopeRepIds: string[] | null
  /** Whose visits / sales count in the month numbers (null = everyone) */
  visitorIds?: string[] | null
  monthStartISO?: string | null
  monthEndISO?: string | null
  salesStart?: string | null
  salesEnd?: string | null
  todayIST: string
  division?: string | null
  managerId?: string | null
  repId?: string | null
  classification?: string | null
  status?: string | null
  search?: string | null
  sort?: string
  limit?: number
  offset?: number
}

export async function getDoctorPage(supabase: RpcClient, q: DoctorPageQuery): Promise<DoctorPage> {
  const data = await callRpc<DoctorPage>(supabase, 'app_doctor_page', {
    p_tenant_id: q.tenantId,
    p_scope_rep_ids: q.scopeRepIds,
    p_visitor_ids: q.visitorIds ?? null,
    p_month_start: q.monthStartISO ?? null,
    p_month_end: q.monthEndISO ?? null,
    p_sales_start: q.salesStart ?? null,
    p_sales_end: q.salesEnd ?? null,
    p_today: q.todayIST,
    p_overdue_days: getOverdueDays(q.tenantId),
    p_default_division: getTenantConfig(q.tenantId).settings.defaultDivision,
    p_division: blank(q.division),
    p_manager_id: blank(q.managerId),
    p_rep_id: blank(q.repId),
    p_classification: blank(q.classification),
    p_status: blank(q.status),
    p_search: q.search?.trim() || null,
    p_sort: q.sort || 'name',
    p_limit: q.limit ?? 20,
    p_offset: q.offset ?? 0,
  })
  return {
    ...data,
    rows: (data.rows || []).map(r => ({ ...r, monthSales: Number(r.monthSales) || 0 })),
    summary: { ...data.summary, sales: Number(data.summary?.sales) || 0 },
  }
}

// -----------------------------------------------------------------------------
// Birthdays this month (small list)
// -----------------------------------------------------------------------------
export type BirthdayDoctor = Pick<Doctor, 'id' | 'name' | 'dob' | 'specialty' | 'area' | 'city' | 'clinic_name' | 'converted_date' | 'prescribing_status'>

export async function getBirthdays(
  supabase: RpcClient,
  q: { tenantId: string; scopeRepIds: string[] | null; month: number; division?: string | null; repId?: string | null }
): Promise<BirthdayDoctor[]> {
  return callRpc<BirthdayDoctor[]>(supabase, 'app_doctor_birthdays', {
    p_tenant_id: q.tenantId,
    p_scope_rep_ids: q.scopeRepIds,
    p_month: q.month,
    p_division: blank(q.division),
    p_rep_id: blank(q.repId),
    p_default_division: getTenantConfig(q.tenantId).settings.defaultDivision,
  })
}

// -----------------------------------------------------------------------------
// Daily Planner pool
// -----------------------------------------------------------------------------
export type PlannerPool = { total: number; rows: { doc: Doctor; need: number }[] }

export async function getPlannerPool(
  supabase: RpcClient,
  q: {
    tenantId: string
    scopeRepIds: string[] | null
    planMonth: string
    needRole: string
    ownerIds?: string[] | null
    division?: string | null
    excludeIds?: string[]
    search?: string | null
    area?: string | null
    targets: { rep: number; area_manager: number }
    limit: number
    offset: number
    /** 'need' (list) or 'suggest' (Plan my day ranking) */
    sort?: 'need' | 'suggest'
    todayIST?: string
    /** My Doctors pills (migration v26/v38). Sent only when set, so older databases keep working. */
    chip?: 'overdue' | 'focus' | 'core' | 'non_prescriber' | 'committed' | null
  }
): Promise<PlannerPool> {
  return callRpc<PlannerPool>(supabase, 'app_planner_pool', {
    p_tenant_id: q.tenantId,
    p_scope_rep_ids: q.scopeRepIds,
    p_plan_month: q.planMonth,
    p_need_role: q.needRole,
    p_owner_ids: q.ownerIds && q.ownerIds.length ? q.ownerIds : null,
    p_division: blank(q.division),
    p_exclude_ids: q.excludeIds && q.excludeIds.length ? q.excludeIds : null,
    p_search: q.search?.trim() || null,
    p_rep_target: q.targets.rep,
    p_manager_target: q.targets.area_manager,
    p_limit: q.limit,
    p_offset: q.offset,
    p_sort: q.sort ?? 'need',
    p_today: q.todayIST ?? null,
    p_class_days: getTenantConfig(q.tenantId).settings.visitCadenceDays ?? DEFAULT_CLASSIFICATION_CADENCE_DAYS,
    ...(q.chip ? { p_chip: q.chip } : {}),
    ...(q.area ? { p_area: q.area.trim() } : {}),
  })
}

// -----------------------------------------------------------------------------
// Team roster (Home team table, CEO people)
// -----------------------------------------------------------------------------
export type RosterRow = {
  repId: string
  repName: string
  role: string
  managerId: string | null
  managerName: string | null
  division: string
  headquarter: string
  totalDoctors: number
  doctorsTwice: number
  doctorsOnce: number
  doctorsNever: number
  focusOnlyCount: number
  focusTwice: number
  focusOnce: number
  focusNever: number
  /** Core and Non-prescriber: doctors and met twice / once / not met (v36) */
  coreOnlyCount: number
  coreTwice: number
  coreOnce: number
  coreNever: number
  nonPrescriberCount: number
  npTwice: number
  npOnce: number
  npNever: number
  newlyCommitted: number
  focusNewlyCommitted: number
  /** Visit days on this person's doctors by the viewer's team */
  poolVisits: number
  sales: number
  /** Every visit by this person in the window */
  ownVisits: number
}

export async function getTeamRoster(
  supabase: RpcClient,
  q: {
    tenantId: string
    viewerId: string
    role: string
    focusId?: string | null
    monthStartISO?: string | null
    monthEndISO?: string | null
    salesStart?: string | null
    salesEnd?: string | null
    commitStart?: string | null
    commitEnd?: string | null
    division?: string | null
    managerId?: string | null
    search?: string | null
    sort?: string
    limit?: number
    offset?: number
  }
): Promise<{ total: number; rows: RosterRow[] }> {
  const data = await callRpc<{ total: number; rows: RosterRow[] }>(supabase, 'app_team_roster', {
    p_tenant_id: q.tenantId,
    p_viewer_id: q.viewerId,
    p_role: q.role,
    p_focus_id: q.focusId ?? null,
    p_month_start: q.monthStartISO ?? null,
    p_month_end: q.monthEndISO ?? null,
    p_sales_start: q.salesStart ?? null,
    p_sales_end: q.salesEnd ?? null,
    p_commit_start: q.commitStart ?? null,
    p_commit_end: q.commitEnd ?? null,
    p_default_division: getTenantConfig(q.tenantId).settings.defaultDivision,
    p_division: blank(q.division),
    p_manager_id: blank(q.managerId),
    p_search: q.search?.trim() || null,
    p_sort: q.sort || 'never_desc',
    p_limit: q.limit ?? 1000,
    p_offset: q.offset ?? 0,
  })
  return { total: data.total, rows: (data.rows || []).map(r => ({ ...r, sales: Number(r.sales) || 0 })) }
}

// -----------------------------------------------------------------------------
// Leaderboard inputs, CEO charts and sales tile
// -----------------------------------------------------------------------------
export async function getPersonPoints(
  supabase: RpcClient,
  q: { tenantId: string; startISO: string; endISO: string; dailyTarget: number; commitStart?: string | null; commitEnd?: string | null }
): Promise<Map<string, { targetDays: number; committedDoctors: number; visits: number }>> {
  const rows = await callRpc<{ employee_id: string; target_days: number; committed_doctors: number; visits?: number }[]>(supabase, 'app_person_points', {
    p_tenant_id: q.tenantId, p_start: q.startISO, p_end: q.endISO, p_daily_target: q.dailyTarget,
    p_commit_start: q.commitStart ?? null, p_commit_end: q.commitEnd ?? null,
  })
  return new Map((rows || []).map(r => [r.employee_id, { targetDays: r.target_days, committedDoctors: r.committed_doctors, visits: Number(r.visits) || 0 }]))
}

export async function getVisitsByDayRole(
  supabase: RpcClient,
  q: { tenantId: string; startISO: string; endISO: string; division?: string | null }
): Promise<{ visit_day: string; role: string; visits: number }[]> {
  return (await callRpcAll<{ visit_day: string; role: string; visits: number }>(supabase, 'rpt_visits_by_day_role', {
    p_tenant_id: q.tenantId, p_start: q.startISO, p_end: q.endISO, p_division: blank(q.division),
  })) || []
}

export async function getSecondaryTotals(
  supabase: RpcClient,
  q: { tenantId: string; month: string; division?: string | null }
): Promise<{ sec: number; fo: number; total: number }> {
  const rows = await callRpc<{ sec: number | string; fo: number | string; total: number | string }[]>(supabase, 'rpt_secondary_totals', {
    p_tenant_id: q.tenantId, p_month: q.month, p_division: blank(q.division),
  })
  const r = rows?.[0]
  return { sec: Number(r?.sec) || 0, fo: Number(r?.fo) || 0, total: Number(r?.total) || 0 }
}
