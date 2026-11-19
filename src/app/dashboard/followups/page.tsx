// src/app/dashboard/followups/page.tsx — Role-Aware Daily Compliance Queue
// PERF: loads ONE day (?date=YYYY-MM-DD, IST) for the caller's team only:
// that day's plans and visits (with their doctors embedded) plus doctors whose
// follow-up falls on that day. Previously 60 days of company-wide visits and
// plans were sent to the browser (~10 MB for an Area Manager).

import { requireSession } from '@/lib/auth-server'
import { createClient } from '@/lib/supabase/server'
import { DailyPlan, Doctor } from '@/types/database'
import { getActiveProducts } from '@/services/productService'
import { FollowupsClientQueue } from '@/components/followups/FollowupsClientQueue'
import { fetchAllWithPagination } from '@/lib/db-utils'
import { isDateStr, istDayEnd, istDayStart, todayISTStr } from '@/lib/dates'
import { followupRange, type FollowupRange } from '@/lib/followupRange'
import { redirect } from 'next/navigation'
import { employeeLabel } from '@/lib/utils'

export const dynamic = 'force-dynamic'

export default async function FollowUpsPage(props: {
  searchParams: Promise<{ date?: string; range?: string }>
}) {
  const { profile } = await requireSession()

  // Follow-up screen is not for rep view (Requirements #4)
  if (profile.role === 'rep') {
    redirect('/dashboard')
  }

  const searchParams = await props.searchParams
  // ?range=week|month: this IST week (Mon–Sun) or month; otherwise one day (?date=, default today)
  const range: FollowupRange = searchParams.range === 'week' || searchParams.range === 'month' ? searchParams.range : 'day'
  const today = todayISTStr()
  const activeDate = range === 'day' && isDateStr(searchParams.date) ? searchParams.date : today
  const { start: rangeStart, end: rangeEnd } = followupRange(range, activeDate)

  const supabase = await createClient()
  const isGlobalExec = ['ceo', 'admin'].includes(profile.role)
  const tenantId = profile.tenant_id

  // 1. Employees (small) and products first: the reporting tree decides which
  //    doctors, plans and visits are fetched, so nothing outside the team is sent.
  const [allEmployees, products] = await Promise.all([
    fetchAllWithPagination<{ id: string; name: string; headquarters: string | null; role: string; manager_id: string | null; division: string }>(() => {
      let q = supabase.from('employees').select('id, name, headquarters, role, manager_id, division, status').eq('status', 'active').order('name')
      if (tenantId) q = q.eq('tenant_id', tenantId)
      if (!isGlobalExec) q = q.eq('division', profile.division)
      return q
    }),
    getActiveProducts(isGlobalExec ? undefined : profile.division, tenantId),
  ])

  const everyone = allEmployees
  const toRepItem = (e: typeof everyone[number]) => ({ id: e.id, name: employeeLabel(e), role: e.role, division: e.division, manager_id: e.manager_id })
  let team = everyone.filter(e => e.role !== 'ceo' && e.role !== 'admin')
  if (profile.role === 'division_manager') {
    const directIds = new Set(everyone.filter(e => e.manager_id === profile.id).map(e => e.id))
    team = everyone.filter(e => e.id === profile.id || e.manager_id === profile.id || (e.manager_id !== null && directIds.has(e.manager_id)))
      .filter(e => e.role !== 'ceo' && e.role !== 'admin')
  } else if (profile.role === 'area_manager') {
    team = everyone.filter(e => e.id === profile.id || e.manager_id === profile.id)
      .filter(e => e.role !== 'ceo' && e.role !== 'admin')
  }
  const repList = team.map(toRepItem).sort((a, b) => a.name.localeCompare(b.name))
  const teamIds = isGlobalExec ? null : team.map(e => e.id)

  // 2. Only the selected day: plans, visits and doctors due for follow-up, scoped to the team.
  const DOCTOR_COLUMNS = 'id, name, specialty, clinic_name, city, area, phone, classification, behavior_notes, assigned_rep_id, follow_up_date, status, rep_employee_id, division, converted_date, dob, anniversary'
  const [dayPlans, dayVisits, dueDoctors] = await Promise.all([
    fetchAllWithPagination<DailyPlan & { doctors: Doctor | null }>(() => {
      let q = supabase.from('daily_plans')
        .select(`id, rep_id, doctor_id, plan_date, planned_by_role, status, visited_at, doctors!inner ( ${DOCTOR_COLUMNS} )`)
        .eq('doctors.status', 'active')
        .gte('plan_date', rangeStart)
        .lte('plan_date', rangeEnd)
      if (tenantId) q = q.eq('tenant_id', tenantId)
      if (teamIds) q = q.in('rep_id', teamIds)
      return q
    }),
    fetchAllWithPagination<{ id: string; doctor_id: string; rep_id: string; visit_date: string; doctors: Doctor | null }>(() => {
      let q = supabase.from('visits')
        .select(`id, doctor_id, rep_id, visit_date, doctors!inner ( ${DOCTOR_COLUMNS} )`)
        .eq('doctors.status', 'active')
        .gte('visit_date', istDayStart(rangeStart))
        .lte('visit_date', istDayEnd(rangeEnd))
      if (tenantId) q = q.eq('tenant_id', tenantId)
      if (teamIds) q = q.in('rep_id', teamIds)
      return q
    }),
    fetchAllWithPagination<Doctor>(() => {
      let q = supabase.from('doctors').select(DOCTOR_COLUMNS).eq('status', 'active').gte('follow_up_date', rangeStart).lte('follow_up_date', rangeEnd)
      if (tenantId) q = q.eq('tenant_id', tenantId)
      if (teamIds) q = q.in('assigned_rep_id', teamIds)
      else if (!isGlobalExec) q = q.eq('division', profile.division)
      return q
    }),
  ])

  // Unique doctors referenced by the day's plans, visits and follow-ups
  const doctorMap = new Map<string, Doctor>()
  dueDoctors.forEach(d => doctorMap.set(d.id, d))
  dayPlans.forEach(p => { if (p.doctors) doctorMap.set(p.doctors.id, p.doctors) })
  dayVisits.forEach(v => { if (v.doctors) doctorMap.set(v.doctors.id, v.doctors) })

  return (
    <FollowupsClientQueue
      activeDate={activeDate}
      range={range}
      rangeStart={rangeStart}
      rangeEnd={rangeEnd}
      products={products}
      currentUserId={profile.id}
      userRole={profile.role}
      repList={repList}
      allDoctorsList={Array.from(doctorMap.values())}
      allVisits={dayVisits.map(v => ({ id: v.id, doctor_id: v.doctor_id, rep_id: v.rep_id, visit_date: v.visit_date }))}
      initialDailyPlans={dayPlans.map(p => ({ ...p, doctors: undefined })) as DailyPlan[]}
    />
  )
}
