'use server'
// src/app/dashboard/visits/calendarActions.ts
// Visits calendar (pop-up on the Visits screen): visits per day for a month, and the
// visits of one selected day. Scope is enforced here, on the server:
//   rep → own visits; area / division manager → their team; CEO / admin → all or one division.

import { createClient } from '@/lib/supabase/server'
import { resolveCalendarScope, type ScopeInput } from '@/lib/calendarScope'
import { callRpc } from '@/services/screenData'
import { isDateStr, isMonthKey, istDayEnd, istDayStart, monthRangeIST } from '@/lib/dates'
import { employeeLabel } from '@/lib/utils'

/** repId: one person's own visits (a manager's own visits, not their team's). division: one division. */
export type CalendarMonth = {
  month: string
  countsByDay: Record<string, number>
  total: number
  activeDays: number
  bestDay: number
}

export async function getVisitCalendarAction(input: ScopeInput & { month: string }): Promise<
  { success: true; data: CalendarMonth } | { success: false; error: string }
> {
  if (!isMonthKey(input.month)) return { success: false, error: 'Invalid month' }
  const scope = await resolveCalendarScope(input)
  if (!scope.ok) return { success: false, error: scope.error }
  const supabase = await createClient()
  const range = monthRangeIST(input.month)
  // Visits per IST day for the scope, counted in SQL (one row per day)
  const rows = await callRpc<{ visit_day: string; visits: number }[]>(supabase, 'rpt_visits_by_day', {
    p_tenant_id: scope.tenantId, p_start: range.startISO, p_end: range.endISO, p_rep_ids: scope.repIds,
  })
  const countsByDay: Record<string, number> = {}
  for (const r of rows || []) countsByDay[String(r.visit_day).slice(0, 10)] = r.visits
  const values = Object.values(countsByDay)
  return {
    success: true,
    data: {
      month: input.month,
      countsByDay,
      total: values.reduce((a, b) => a + b, 0),
      activeDays: values.filter(v => v > 0).length,
      bestDay: values.length ? Math.max(...values) : 0,
    },
  }
}

export type DayVisit = {
  id: string
  /** IST date, e.g. "13 Nov" (shown when a whole month is listed) */
  date: string
  time: string
  doctorId: string
  doctorName: string
  specialty: string | null
  committedDoctor: boolean
  /** focus / core / non_prescriber */
  classification: string
  repName: string
  reaction: string | null
  committed: boolean
}

/** Visits of one IST day, or of a range of days when `to` is given (a month for one person's doctor list). */
export async function getDayVisitsAction(input: ScopeInput & { day: string; to?: string }): Promise<
  { success: true; visits: DayVisit[] } | { success: false; error: string }
> {
  if (!isDateStr(input.day) || (input.to !== undefined && !isDateStr(input.to))) return { success: false, error: 'Invalid day' }
  const scope = await resolveCalendarScope(input)
  if (!scope.ok) return { success: false, error: scope.error }
  const supabase = await createClient()
  let q = supabase.from('visits')
    .select('id, visit_date, reaction, committed, doctor_id, rep_id, doctors!inner ( name, specialty, converted_date, prescribing_status, classification ), employees ( name, headquarters )')
    .eq('doctors.status', 'active')
    .eq('tenant_id', scope.tenantId)
    .gte('visit_date', istDayStart(input.day))
    .lte('visit_date', istDayEnd(input.to ?? input.day))
    .order('visit_date', { ascending: true })
    .limit(500)
  if (scope.repIds) q = q.in('rep_id', scope.repIds)
  const { data, error } = await q
  if (error) return { success: false, error: error.message }
  type Row = {
    id: string; visit_date: string; reaction: string | null; committed: boolean | null; doctor_id: string
    doctors: { name: string; specialty: string | null; converted_date: string | null; prescribing_status: string | null; classification: string | null } | null
    employees: { name: string; headquarters: string | null } | null
  }
  return {
    success: true,
    visits: ((data || []) as unknown as Row[]).map(v => ({
      id: v.id,
      date: new Date(v.visit_date).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', timeZone: 'Asia/Kolkata' }),
      time: new Date(v.visit_date).toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit', timeZone: 'Asia/Kolkata' }),
      doctorId: v.doctor_id,
      doctorName: v.doctors?.name || 'Doctor',
      specialty: v.doctors?.specialty || null,
      committedDoctor: Boolean(v.doctors?.converted_date) || v.doctors?.prescribing_status === 'committed',
      classification: v.doctors?.classification || 'focus',
      repName: employeeLabel(v.employees) || '—',
      reaction: v.reaction,
      committed: Boolean(v.committed),
    })),
  }
}

export type BreakdownRow = {
  visitorId: string
  name: string
  role: string
  headquarters: string
  division: string
  managerId: string | null
  visits: number
  doctors: number
}

/**
 * Visits per person for a range of IST days (one day, or a month), for everyone in the caller's scope.
 * The screen adds these up per division and per area manager's team.
 */
export async function getVisitBreakdownAction(input: { from: string; to: string }): Promise<
  { success: true; rows: BreakdownRow[] } | { success: false; error: string }
> {
  if (!isDateStr(input.from) || !isDateStr(input.to)) return { success: false, error: 'Invalid range' }
  const scope = await resolveCalendarScope({})
  if (!scope.ok) return { success: false, error: scope.error }
  const supabase = await createClient()
  const rows = await callRpc<{
    visitor_id: string; name: string; role: string; headquarters: string; division: string
    manager_id: string | null; visits: number; doctors: number
  }[]>(supabase, 'rpt_visits_breakdown', {
    p_tenant_id: scope.tenantId, p_start: istDayStart(input.from), p_end: istDayEnd(input.to), p_rep_ids: scope.repIds,
  })
  return {
    success: true,
    rows: (rows || []).map(r => ({
      visitorId: r.visitor_id, name: r.name, role: r.role, headquarters: r.headquarters, division: r.division,
      managerId: r.manager_id, visits: Number(r.visits) || 0, doctors: Number(r.doctors) || 0,
    })),
  }
}
