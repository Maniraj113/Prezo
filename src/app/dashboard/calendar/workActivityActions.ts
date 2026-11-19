'use server'
// src/app/dashboard/calendar/workActivityActions.ts
// My days: record leave, meeting, training or admin work for a day (field work comes from visits by itself).
// Who may do what is decided here, on the server:
//   • a person records and deletes their own days, today or in the past or future;
//   • a manager records and deletes days for people in their team;
//   • the CEO / admin can do it for anyone in the company.
// No approval. Past days are allowed (up to a year back, to catch a wrong year).

import { createClient } from '@/lib/supabase/server'
import { requireActor, getTeamMemberIds, type Actor } from '@/lib/withAuth'
import { resolveCalendarScope, type ScopeInput } from '@/lib/calendarScope'
import { addDays, isDateStr, isMonthKey, monthRangeIST, todayISTStr } from '@/lib/dates'
import { getWorkingDays } from '@/lib/config/tenant'
import { employeeLabel } from '@/lib/utils'
import {
  DEFAULT_WORK_ACTIVITY_TYPES, MAX_DAYS_BACK, MAX_RANGE_DAYS, canDeleteActivityLog, activityTypesForRole, listWorkingDates, spanDays, type WorkActivityType,
} from '@/lib/workActivities'

export type WorkActivityLogView = {
  id: string
  employeeId: string
  /** "Name · HEADQUARTERS" */
  who: string
  activityDate: string
  activityTypeId: string
  activityLabel: string
  color: string
  countsAsWorkingDay: boolean
  note: string | null
  canDelete: boolean
}

type Result<T> = ({ success: true } & T) | { success: false; error: string }
const UUID = /^[0-9a-f-]{36}$/i
const isManagerRole = (role: string) => role === 'area_manager' || role === 'division_manager' || role === 'ceo' || role === 'admin'

type TypeRow = {
  id: string; code: string; label: string; color: string; counts_as_working_day: boolean
  requires_note: boolean; allowed_roles: string[] | null
}
const toType = (r: TypeRow): WorkActivityType => ({
  id: r.id, code: r.code, label: r.label, color: r.color, countsAsWorkingDay: r.counts_as_working_day, requiresNote: r.requires_note, allowedRoles: r.allowed_roles,
})

/** Can this actor record or delete days for `employeeId`? Self always; managers for their team; CEO / admin for the company. */
async function mayActFor(actor: Actor, employeeId: string): Promise<boolean> {
  if (employeeId === actor.employeeId) return true
  if (actor.role === 'rep') return false
  if (actor.role === 'ceo' || actor.role === 'admin') return true
  return (await getTeamMemberIds(actor)).includes(employeeId)
}

/** Day types this person can pick. A company with none yet gets the starting list on first use. */
export async function getWorkActivityTypesAction(): Promise<Result<{ types: WorkActivityType[] }>> {
  const auth = await requireActor()
  if ('error' in auth) return { success: false, error: auth.error || 'Unauthorized' }
  const { actor } = auth
  const supabase = await createClient()
  const read = () => supabase.from('work_activity_types')
    .select('id, code, label, color, counts_as_working_day, requires_note, allowed_roles')
    .eq('tenant_id', actor.tenantId).eq('is_active', true).order('sort_order', { ascending: true })
  let { data, error } = await read()
  if (error) return { success: false, error: error.message }
  if (!data || data.length === 0) {
    const { error: seedError } = await supabase.from('work_activity_types')
      .upsert(DEFAULT_WORK_ACTIVITY_TYPES.map(t => ({ ...t, tenant_id: actor.tenantId })), { onConflict: 'tenant_id,code', ignoreDuplicates: true })
    if (seedError) return { success: false, error: seedError.message }
    ;({ data, error } = await read())
    if (error) return { success: false, error: error.message }
  }
  return { success: true, types: activityTypesForRole((data || []).map(toType), actor.role) }
}

/** Entries for one month, for the person, team or division the screen is looking at. */
export async function getWorkActivityLogsAction(input: ScopeInput & { month: string }): Promise<Result<{ entries: WorkActivityLogView[] }>> {
  if (!isMonthKey(input.month)) return { success: false, error: 'Invalid month' }
  const scope = await resolveCalendarScope(input)
  if (!scope.ok) return { success: false, error: scope.error }
  const auth = await requireActor()
  if ('error' in auth) return { success: false, error: auth.error || 'Unauthorized' }
  const { actor } = auth
  const supabase = await createClient()
  const range = monthRangeIST(input.month)
  let q = supabase.from('work_activity_logs')
    .select('id, employee_id, activity_date, note, activity_type_id, work_activity_types ( label, color, counts_as_working_day ), employees!work_activity_logs_employee_id_fkey ( name, headquarters )')
    .eq('tenant_id', scope.tenantId)
    .gte('activity_date', range.startDate).lte('activity_date', range.endDate)
    .order('activity_date', { ascending: true })
    .limit(3000)
  if (scope.repIds) q = q.in('employee_id', scope.repIds)
  const { data, error } = await q
  if (error) return { success: false, error: error.message }
  type Row = {
    id: string; employee_id: string; activity_date: string; note: string | null; activity_type_id: string
    work_activity_types: { label: string; color: string; counts_as_working_day: boolean } | null
    employees: { name: string; headquarters: string | null } | null
  }
  const manager = isManagerRole(actor.role)
  return {
    success: true,
    entries: ((data || []) as unknown as Row[]).map(r => ({
      id: r.id,
      employeeId: r.employee_id,
      who: employeeLabel(r.employees) || '—',
      activityDate: r.activity_date,
      activityTypeId: r.activity_type_id,
      activityLabel: r.work_activity_types?.label ?? 'Other',
      color: r.work_activity_types?.color ?? '#CBD5E1',
      countsAsWorkingDay: r.work_activity_types?.counts_as_working_day ?? true,
      note: r.note,
      canDelete: canDeleteActivityLog({ isSelf: r.employee_id === actor.employeeId, isManager: manager }),
    })),
  }
}

/** Record a type for one day or a range of days (weekends and non-working weekdays are skipped). */
export async function saveWorkActivityLogsAction(input: {
  employeeId?: string | null; activityTypeId: string; from: string; to?: string | null; note?: string | null
}): Promise<Result<{ days: number }>> {
  const auth = await requireActor()
  if ('error' in auth) return { success: false, error: auth.error || 'Unauthorized' }
  const { actor } = auth
  const targetId = input.employeeId || actor.employeeId
  if (!UUID.test(targetId) || !UUID.test(input.activityTypeId)) return { success: false, error: 'Invalid request' }
  if (!isDateStr(input.from) || (input.to != null && input.to !== '' && !isDateStr(input.to))) return { success: false, error: 'Invalid date' }
  const from = input.from
  const to = input.to || input.from
  const today = todayISTStr()
  if (from < addDays(today, -MAX_DAYS_BACK)) return { success: false, error: 'That date is too far in the past' }
  if (to < from) return { success: false, error: 'The end date is before the start date' }
  if (spanDays(from, to) > MAX_RANGE_DAYS) return { success: false, error: `Pick at most ${MAX_RANGE_DAYS} days at a time` }
  if (!(await mayActFor(actor, targetId))) return { success: false, error: 'You cannot record days for this person' }

  const supabase = await createClient()
  // The person the days are for: same company, and their role decides which types they can pick
  const { data: target, error: targetErr } = await supabase.from('employees').select('id, tenant_id, role').eq('id', targetId).maybeSingle()
  if (targetErr || !target || target.tenant_id !== actor.tenantId) return { success: false, error: 'Person not found' }

  const { data: type, error: typeErr } = await supabase.from('work_activity_types')
    .select('id, code, label, color, counts_as_working_day, requires_note, allowed_roles')
    .eq('id', input.activityTypeId).eq('tenant_id', actor.tenantId).eq('is_active', true).maybeSingle()
  if (typeErr || !type) return { success: false, error: 'That day type is not available' }
  if (type.allowed_roles && !type.allowed_roles.includes(target.role)) return { success: false, error: `${type.label} is not available for this person` }

  const note = (input.note || '').trim().slice(0, 200)
  if (type.requires_note && !note) return { success: false, error: `Add a short note for ${type.label}` }

  const days = listWorkingDates(from, to, getWorkingDays(actor.tenantId))
  if (days.length === 0) return { success: false, error: 'Those days are not working days' }

  const { error } = await supabase.from('work_activity_logs').upsert(
    days.map(day => ({ tenant_id: actor.tenantId, employee_id: targetId, activity_date: day, activity_type_id: type.id, note: note || null, recorded_by: actor.employeeId })),
    { onConflict: 'employee_id,activity_date' },
  )
  if (error) return { success: false, error: error.message }
  return { success: true, days: days.length }
}

/** Delete one entry. A person can delete their own; a manager can delete any entry of their team. */
export async function deleteWorkActivityLogAction(entryId: string): Promise<Result<unknown>> {
  if (!UUID.test(entryId)) return { success: false, error: 'Invalid request' }
  const auth = await requireActor()
  if ('error' in auth) return { success: false, error: auth.error || 'Unauthorized' }
  const { actor } = auth
  const supabase = await createClient()
  const { data: entry, error: readErr } = await supabase.from('work_activity_logs')
    .select('id, employee_id, activity_date, tenant_id').eq('id', entryId).maybeSingle()
  if (readErr || !entry || entry.tenant_id !== actor.tenantId) return { success: false, error: 'Entry not found' }
  const isSelf = entry.employee_id === actor.employeeId
  if (!(await mayActFor(actor, entry.employee_id))) return { success: false, error: 'You cannot change this entry' }
  if (!canDeleteActivityLog({ isSelf, isManager: isManagerRole(actor.role) })) return { success: false, error: 'You cannot change this entry' }
  const { error } = await supabase.from('work_activity_logs').delete().eq('id', entryId).eq('tenant_id', actor.tenantId)
  if (error) return { success: false, error: error.message }
  return { success: true }
}
