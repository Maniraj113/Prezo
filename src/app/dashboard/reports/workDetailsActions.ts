'use server'
// src/app/dashboard/reports/workDetailsActions.ts
// Work details report: for every rep and area manager, the days of a month with visits, leave, meetings and so on.
// CEO / admin see everyone (or one division); a division manager sees only their own division.
// Numbers: visits per person per day in SQL (rpt_visits_by_person_day), marks from work_activity_logs.

import { createClient } from '@/lib/supabase/server'
import { requireActor } from '@/lib/withAuth'
import { callRpc } from '@/services/screenData'
import { isMonthKey, istDayEnd, istDayStart, monthRangeIST, todayISTStr } from '@/lib/dates'
import { getWorkingDays } from '@/lib/config/tenant'
import { formatPersonName } from '@/lib/utils'

export type WorkDetailsPerson = { id: string; name: string; headquarters: string; role: 'rep' | 'area_manager'; division: string }
export type WorkDetailsVisit = { personId: string; day: string; visits: number }
export type WorkDetailsMark = { personId: string; day: string; code: string; label: string; color: string; note: string | null; countsAsWorkingDay: boolean }

export type WorkDetailsData = {
  month: string
  todayIST: string
  workingWeekdays: number[]
  people: WorkDetailsPerson[]
  visits: WorkDetailsVisit[]
  marks: WorkDetailsMark[]
}

const MAX_PEOPLE = 500

export async function getWorkDetailsAction(input: { month: string; division?: string | null }): Promise<
  { success: true; data: WorkDetailsData } | { success: false; error: string }
> {
  if (!isMonthKey(input.month)) return { success: false, error: 'Invalid month' }
  const auth = await requireActor({ roles: ['ceo', 'admin', 'division_manager'] })
  if ('error' in auth) return { success: false, error: auth.error || 'Unauthorized' }
  const { actor } = auth
  const supabase = await createClient()

  // A division manager only ever sees their own division
  const division = actor.role === 'division_manager' ? actor.division : (input.division || null)

  let q = supabase.from('employees').select('id, name, headquarters, role, division')
    .eq('tenant_id', actor.tenantId).eq('status', 'active').in('role', ['rep', 'area_manager'])
    .order('name', { ascending: true }).limit(MAX_PEOPLE)
  if (division) q = q.ilike('division', division.replace(/[\\%_]/g, c => `\\${c}`))
  const { data: emps, error: empErr } = await q
  if (empErr) return { success: false, error: empErr.message }
  const people: WorkDetailsPerson[] = (emps || []).map(e => ({
    id: e.id, name: formatPersonName(e.name), headquarters: e.headquarters ?? '', role: e.role as 'rep' | 'area_manager', division: e.division ?? '',
  }))
  const ids = people.map(p => p.id)
  if (ids.length === 0) {
    return { success: true, data: { month: input.month, todayIST: todayISTStr(), workingWeekdays: getWorkingDays(actor.tenantId), people: [], visits: [], marks: [] } }
  }

  const range = monthRangeIST(input.month)
  try {
    const [visitRows, markRes] = await Promise.all([
      callRpc<{ person_id: string; visit_day: string; visits: number }[]>(supabase, 'rpt_visits_by_person_day', {
        p_tenant_id: actor.tenantId, p_start: istDayStart(range.startDate), p_end: istDayEnd(range.endDate), p_person_ids: ids,
      }),
      // The company's marks for the month (a few hundred rows at most); people are matched below
      supabase.from('work_activity_logs')
        .select('employee_id, activity_date, note, work_activity_types ( code, label, color, counts_as_working_day )')
        .eq('tenant_id', actor.tenantId).gte('activity_date', range.startDate).lte('activity_date', range.endDate).limit(5000),
    ])
    if (markRes.error) return { success: false, error: markRes.error.message }
    const inScope = new Set(ids)
    type MarkRow = { employee_id: string; activity_date: string; note: string | null; work_activity_types: { code: string; label: string; color: string; counts_as_working_day: boolean } | null }
    return {
      success: true,
      data: {
        month: input.month,
        todayIST: todayISTStr(),
        workingWeekdays: getWorkingDays(actor.tenantId),
        people,
        visits: (visitRows || []).map(r => ({ personId: r.person_id, day: String(r.visit_day).slice(0, 10), visits: Number(r.visits) || 0 })),
        marks: ((markRes.data || []) as unknown as MarkRow[])
          .filter(m => inScope.has(m.employee_id))
          .map(m => ({
            personId: m.employee_id, day: m.activity_date, code: m.work_activity_types?.code ?? 'other', label: m.work_activity_types?.label ?? 'Other',
            color: m.work_activity_types?.color ?? '#CBD5E1', note: m.note, countsAsWorkingDay: m.work_activity_types?.counts_as_working_day ?? true,
          })),
      },
    }
  } catch (err) {
    return { success: false, error: err instanceof Error ? err.message : String(err) }
  }
}
