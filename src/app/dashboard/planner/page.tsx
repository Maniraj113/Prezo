// src/app/dashboard/planner/page.tsx
// PERF: two small waves. Employees first (to resolve the team), then the
// team's doctor pool plus ONLY the selected day's (?date=) plans and visits.
// Previously 28 days of company-wide plans and visits were sent (~7 MB).
import { createClient } from '@/lib/supabase/server'
import { requireSession } from '@/lib/auth-server'
import { DailyPlanner } from '@/components/planner/DailyPlanner'
import { Doctor, DailyPlan, Visit } from '@/types/database'
import { getActiveProducts } from '@/services/productService'

import { fetchAllWithPagination } from '@/lib/db-utils'
import { isDateStr, istDayEnd, istDayStart, todayISTStr } from '@/lib/dates'
import { employeeLabel } from '@/lib/utils'

export const dynamic = 'force-dynamic'

const PLANNER_DOCTOR_COLUMNS = 'id, name, specialty, clinic_name, city, area, phone, assigned_rep_id, follow_up_date, status, rep_employee_id, division, classification, converted_date, prescribing_status'

const getRoleAbbr = (role: string) => {
  switch (role) {
    case 'area_manager': return 'AM';
    case 'division_manager': return 'DM';
    case 'ceo': return 'CEO';
    case 'admin': return 'ADMIN';
    case 'rep': return 'REP';
    default: return role.replace('_', ' ').toUpperCase();
  }
}

export default async function PlannerPage(props: {
  searchParams: Promise<{ division?: string; date?: string }>
}) {
  const searchParams = await props.searchParams
  const selectedDivision = searchParams.division || 'ALL'
  const activeDate = isDateStr(searchParams.date) ? searchParams.date : todayISTStr()

  const { profile } = await requireSession()
  const supabase = await createClient()

  const isRep = profile.role === 'rep'
  const isGlobalExec = ['ceo', 'admin'].includes(profile.role)
  const tenantId = profile.tenant_id
  const divisionScope = !isGlobalExec ? profile.division : (selectedDivision !== 'ALL' ? selectedDivision : null)

  // 1. Employees (small) first: the reporting tree decides which doctors,
  //    plans and visits are fetched, so nothing outside the team reaches the browser.
  const [everyone, products] = await Promise.all([
    isRep
      ? Promise.resolve([] as { id: string; name: string; headquarters: string | null; role: string; manager_id: string | null; division: string }[])
      : fetchAllWithPagination<{ id: string; name: string; headquarters: string | null; role: string; manager_id: string | null; division: string }>(() => {
          let q = supabase.from('employees').select('id, name, headquarters, role, manager_id, division, status').eq('status', 'active')
          if (tenantId) q = q.eq('tenant_id', tenantId)
          if (divisionScope) q = q.eq('division', divisionScope)
          return q
        }),
    getActiveProducts(divisionScope || undefined, tenantId),
  ])

  // ── Reporting tree (in memory, employees only) ──
  let team: typeof everyone = []
  if (isRep) {
    team = []
  } else if (profile.role === 'division_manager') {
    const directIds = new Set(everyone.filter(e => e.manager_id === profile.id).map(e => e.id))
    team = everyone.filter(e => e.id === profile.id || e.manager_id === profile.id || (e.manager_id !== null && directIds.has(e.manager_id)))
  } else if (profile.role === 'area_manager') {
    team = everyone.filter(e => e.id === profile.id || e.manager_id === profile.id)
  } else {
    team = everyone
  }
  team = team.filter(e => e.role !== 'ceo' && e.role !== 'admin')

  const repList = team
    .map(e => ({
      id: e.id,
      name: `${employeeLabel(e)} (${getRoleAbbr(e.role)})`,
      role: e.role,
      division: e.division,
    }))
    .sort((a, b) => a.name.localeCompare(b.name))

  // Rep: own doctors. Managers: their team. CEO/Admin: the (optionally division-filtered) tenant.
  const scopeRepIds: string[] | null = isRep ? [profile.id] : isGlobalExec ? null : team.map(e => e.id)

  // 2. Only the selected day: plans, visits, and the doctors on the plan (planned or follow-up due).
  //    The "add doctors" pool is loaded page by page from the browser (getPlannerPoolAction).
  const [dailyPlansList, visitsList, followUpDoctors] = await Promise.all([
    fetchAllWithPagination<DailyPlan & { doctors: Doctor | null }>(() => {
      let q = supabase.from('daily_plans')
        .select(`id, rep_id, doctor_id, plan_date, planned_by_role, status, visited_at, visit_id, doctors!inner ( ${PLANNER_DOCTOR_COLUMNS} )`)
        .eq('doctors.status', 'active')
        .eq('plan_date', activeDate)
      if (tenantId) q = q.eq('tenant_id', tenantId)
      if (scopeRepIds) q = q.in('rep_id', scopeRepIds)
      return q
    }),
    fetchAllWithPagination<Visit>(() => {
      let q = supabase.from('visits')
        .select('id, doctor_id, rep_id, visit_date, reaction, committed, promises, next_action, created_at, doctors!inner ( status )')
        .eq('doctors.status', 'active')
        .gte('visit_date', istDayStart(activeDate))
        .lte('visit_date', istDayEnd(activeDate))
      if (tenantId) q = q.eq('tenant_id', tenantId)
      if (scopeRepIds) q = q.in('rep_id', scopeRepIds)
      return q
    }),
    fetchAllWithPagination<Doctor>(() => {
      let q = supabase.from('doctors').select(PLANNER_DOCTOR_COLUMNS).eq('status', 'active').eq('follow_up_date', activeDate)
      if (tenantId) q = q.eq('tenant_id', tenantId)
      if (scopeRepIds) q = q.in('assigned_rep_id', scopeRepIds)
      else if (divisionScope) q = q.eq('division', divisionScope)
      return q
    }),
  ])

  // Doctors on the day's plans (joined in the plans query) plus follow-ups due that day
  const byId = new Map<string, Doctor>(followUpDoctors.map(d => [d.id, d]))
  for (const p of dailyPlansList) if (p.doctors && !byId.has(p.doctors.id)) byId.set(p.doctors.id, p.doctors)
  const plannedDoctors = Array.from(byId.values())
  const plansForClient: DailyPlan[] = dailyPlansList.map(({ doctors: _d, ...plan }) => plan)

  return (
    <div style={{ maxWidth: '1200px', margin: '0 auto' }}>
      <DailyPlanner
        activeDate={activeDate}
        doctors={plannedDoctors}
        userId={profile.id}
        role={profile.role}
        repList={isRep ? [] : repList}
        selectedDivision={selectedDivision}
        initialDailyPlans={plansForClient}
        initialVisits={visitsList}
        products={products || []}
      />
    </div>
  )
}
