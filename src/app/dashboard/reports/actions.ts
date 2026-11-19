'use server'
// src/app/dashboard/reports/actions.ts
// Drill-down of the "Missing birthday & anniversary" report: one rep's doctors, loaded when opened.

import { createClient } from '@/lib/supabase/server'
import { requireActor } from '@/lib/withAuth'
import { callRpc } from '@/services/screenData'
import { timeframeWindow } from '@/services/reportsScreen'
import type { ItemizedDoctorInfo } from '@/services/reportsService'

export async function getMissingDetailsDoctorsAction(input: { repId: string; timeframe: string }): Promise<
  { success: true; doctors: ItemizedDoctorInfo[] } | { success: false; error: string }
> {
  const auth = await requireActor({ roles: ['ceo', 'division_manager', 'admin'] })
  if ('error' in auth) return { success: false, error: auth.error || 'Unauthorized' }
  if (!/^[0-9a-f-]{36}$/i.test(input.repId)) return { success: false, error: 'Invalid rep' }
  const { actor } = auth
  const supabase = await createClient()
  if (actor.role === 'division_manager') {
    // Division managers only see reps of their own division
    const { data } = await supabase.from('employees').select('division').eq('id', input.repId).maybeSingle()
    if (!data || (data.division || '').toLowerCase() !== (actor.division || '').toLowerCase()) return { success: false, error: 'Forbidden' }
  }
  const win = timeframeWindow(input.timeframe)
  try {
    const doctors = await callRpc<ItemizedDoctorInfo[]>(supabase, 'rpt_missing_details_doctors', {
      p_tenant_id: actor.tenantId, p_rep_id: input.repId,
      p_tf_start: win.startISO, p_tf_end: win.endISO, p_sales_start: win.startDate, p_sales_end: win.endDate,
    })
    return { success: true, doctors: (doctors || []).map(d => ({ ...d, totalSales: Number(d.totalSales) || 0 })) }
  } catch (err) {
    return { success: false, error: err instanceof Error ? err.message : String(err) }
  }
}
