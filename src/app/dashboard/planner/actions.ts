'use server'

import { createClient } from '@/lib/supabase/server'
import { doctorDivisionAllowed } from '@/lib/withAuth'
import { requireSession } from '@/lib/auth-server'
import { revalidatePath } from 'next/cache'
import { trackEventServer, logApiMetricServer } from '@/lib/analytics-server'
import { DEFAULT_TENANT_ID } from '@/lib/config/tenant'
import { getErrorMessage } from '@/lib/utils'

/**
 * Saves pending plans for (rep, day, doctors) without relying on a unique
 * constraint: some databases (e.g. the dev project) do not have
 * unique_rep_doctor_plan_date, and ON CONFLICT then fails with 42P10.
 * Existing rows are set back to pending; missing ones are inserted.
 */
async function savePendingPlans(
  supabase: Awaited<ReturnType<typeof createClient>>,
  p: { tenantId: string; repId: string; doctorIds: string[]; planDate: string; plannedByRole: string }
): Promise<{ error: { message: string } | null }> {
  const { data: existing, error: readErr } = await supabase
    .from('daily_plans')
    .select('id, doctor_id')
    .eq('rep_id', p.repId)
    .eq('plan_date', p.planDate)
    .in('doctor_id', p.doctorIds)
  if (readErr) return { error: readErr }

  const existingIds = (existing || []).map(r => r.id)
  const have = new Set((existing || []).map(r => r.doctor_id))
  const missing = p.doctorIds.filter(id => !have.has(id))

  const [upd, ins] = await Promise.all([
    existingIds.length
      ? supabase.from('daily_plans').update({ status: 'pending', planned_by_role: p.plannedByRole }).in('id', existingIds)
      : Promise.resolve({ error: null }),
    missing.length
      ? supabase.from('daily_plans').insert(missing.map(doctorId => ({
          tenant_id: p.tenantId,
          rep_id: p.repId,
          doctor_id: doctorId,
          plan_date: p.planDate,
          planned_by_role: p.plannedByRole,
          status: 'pending' as const,
        })))
      : Promise.resolve({ error: null }),
  ])
  return { error: upd.error || ins.error }
}

export async function toggleDailyPlanAction(params: {
  doctorId: string
  planDate: string // YYYY-MM-DD
  plan: boolean
  targetRepId?: string
}) {
  // PERF: the Planner updates its list optimistically, so this action only
  // has to save. Three waves at most (session → access check → write), and
  // no revalidatePath: re-rendering the whole Planner inside this response
  // used to add ~1 s to every "Add to Plan" tap.
  const { profile } = await requireSession()
  const supabase = await createClient()

  const { doctorId, planDate, plan, targetRepId } = params
  if (!/^\d{4}-\d{2}-\d{2}$/.test(planDate)) {
    return { success: false, error: 'Invalid plan date' }
  }

  const isExec = profile.role === 'admin' || profile.role === 'ceo'
  const isManager = profile.role === 'area_manager' || profile.role === 'division_manager'
  const tenantId = profile.tenant_id || DEFAULT_TENANT_ID
  const actor = {
    employeeId: profile.id,
    tenantId,
    role: profile.role,
    division: profile.division,
    managerId: profile.manager_id,
    headquarters: profile.headquarters || profile.territory || null,
    territory: profile.headquarters || profile.territory || null,
    email: profile.email,
    name: profile.name,
    profile
  }

  // Access check: doctor lookup and the manager's team list in parallel (one wave)
  const { getTeamMemberIds } = await import('@/lib/withAuth')
  const [docRes, teamIds] = await Promise.all([
    supabase.from('doctors').select('id, assigned_rep_id, division').eq('id', doctorId).eq('tenant_id', tenantId).eq('status', 'active').maybeSingle(),
    isManager ? getTeamMemberIds(actor) : Promise.resolve([] as string[]),
  ])

  let effectiveRepId = profile.id
  if (targetRepId && targetRepId !== 'ALL' && profile.role !== 'rep') {
    if (isManager && targetRepId !== profile.id && !teamIds.includes(targetRepId)) {
      return { success: false, error: 'Forbidden: You can only plan visits for representatives within your managed team.' }
    }
    effectiveRepId = targetRepId
  }

  const targetDoc = docRes.data
  // Only active doctors can be planned (removing an old plan is still allowed)
  if (plan && !targetDoc) {
    return { success: false, error: 'Doctor not found or inactive.' }
  }
  if (!isExec && targetDoc) {
    const owner = targetDoc.assigned_rep_id
    const allowed = profile.role === 'rep'
      ? owner === profile.id
      : (!owner || owner === profile.id || teamIds.includes(owner))
    if (!allowed) {
      return { success: false, error: 'Forbidden: You can only plan visits for doctors assigned to your managed team.' }
    }
    if (!doctorDivisionAllowed({ role: profile.role, division: profile.division }, targetDoc)) {
      return { success: false, error: 'Forbidden: Doctor belongs to a different division.' }
    }
  }

  const plannedByRole = profile.role === 'rep' ? 'rep' : 'manager'

  try {
    if (plan) {
      // Save the plan and set the follow-up date in parallel
      const [{ error: planErr }, { error: docErr }] = await Promise.all([
        savePendingPlans(supabase, { tenantId, repId: effectiveRepId, doctorIds: [doctorId], planDate, plannedByRole }),
        supabase
          .from('doctors')
          .update({ follow_up_date: planDate })
          .eq('id', doctorId)
          .eq('status', 'active'),
      ])

      if (planErr) {
        console.error('Error saving daily_plans:', planErr)
        logApiMetricServer('/api/planner/toggle', 'POST', 500, 140, effectiveRepId, profile.role, planErr.message).catch(() => {})
        return { success: false, error: planErr.message }
      }
      if (docErr) console.warn('Planner: follow-up date not updated:', docErr.message)
      trackEventServer('Planned Doctor Visit', effectiveRepId, profile.role, { doctorId, planDate }, '/dashboard/planner').catch(() => {})
      logApiMetricServer('/api/planner/toggle', 'POST', 200, 45, effectiveRepId, profile.role).catch(() => {})
    } else {
      // Remove the pending plan and clear the follow-up date only if it pointed at this plan
      const [{ error: delErr }] = await Promise.all([
        supabase
          .from('daily_plans')
          .delete()
          .eq('tenant_id', tenantId)
          .eq('rep_id', effectiveRepId)
          .eq('doctor_id', doctorId)
          .eq('plan_date', planDate)
          .eq('status', 'pending'),
        supabase
          .from('doctors')
          .update({ follow_up_date: null })
          .eq('id', doctorId)
          .eq('follow_up_date', planDate),
      ])
      if (delErr) {
        console.error('Error removing daily plan:', delErr)
        return { success: false, error: delErr.message }
      }
      trackEventServer('Unplanned Doctor Visit', effectiveRepId, profile.role, { doctorId, planDate }, '/dashboard/planner').catch(() => {})
      logApiMetricServer('/api/planner/toggle', 'POST', 200, 40, effectiveRepId, profile.role).catch(() => {})
    }

    return { success: true }
  } catch (err) {
    console.error('Error in toggleDailyPlanAction:', err)
    logApiMetricServer('/api/planner/toggle', 'POST', 500, 150, effectiveRepId, profile.role, getErrorMessage(err)).catch(() => {})
    return { success: false, error: getErrorMessage(err) || 'Failed to update plan' }
  }
}

/**
 * P-01: Batch plan multiple doctors in a single round-trip (Zero-Waterfall Rule)
 */
export async function batchPlanDoctorsAction(params: {
  doctorIds: string[]
  planDate: string
  targetRepId?: string
}) {
  const { profile } = await requireSession()
  const supabase = await createClient()

  const { doctorIds, planDate, targetRepId } = params
  if (!doctorIds || doctorIds.length === 0) {
    return { success: true, count: 0 }
  }

  let effectiveRepId = profile.id
  if (targetRepId && targetRepId !== 'ALL' && profile.role !== 'rep') {
    if (profile.role !== 'admin' && profile.role !== 'ceo') {
      const { assertTeamAccess } = await import('@/lib/withAuth')
      const actor = {
        employeeId: profile.id,
        tenantId: profile.tenant_id || DEFAULT_TENANT_ID,
        role: profile.role,
        division: profile.division,
        managerId: profile.manager_id,
        headquarters: profile.headquarters || profile.territory || null,
        territory: profile.headquarters || profile.territory || null,
        email: profile.email,
        name: profile.name,
        profile
      }
      const hasAccess = await assertTeamAccess(actor, targetRepId)
      if (!hasAccess) {
        return { success: false, error: 'Forbidden: You can only plan visits for representatives within your managed team.' }
      }
    }
    effectiveRepId = targetRepId
  }

  const plannedByRole = profile.role === 'rep' ? 'rep' : 'manager'
  const tenantId = profile.tenant_id || DEFAULT_TENANT_ID

  // Only active doctors of this tenant, and (below exec level) only doctors the caller may plan
  const isExec = profile.role === 'admin' || profile.role === 'ceo'
  const { getTeamMemberIds } = await import('@/lib/withAuth')
  const [{ data: activeDocs, error: docLookupErr }, teamIds] = await Promise.all([
    supabase.from('doctors').select('id, assigned_rep_id, division')
      .in('id', doctorIds).eq('tenant_id', tenantId).eq('status', 'active'),
    profile.role === 'area_manager' || profile.role === 'division_manager'
      ? getTeamMemberIds({
          employeeId: profile.id, tenantId, role: profile.role, division: profile.division,
          managerId: profile.manager_id, headquarters: profile.headquarters || profile.territory || null, territory: profile.headquarters || profile.territory || null,
          email: profile.email, name: profile.name, profile,
        })
      : Promise.resolve([] as string[]),
  ])
  if (docLookupErr) {
    return { success: false, error: docLookupErr.message }
  }
  const allowedIds = (activeDocs || [])
    .filter(d => {
      if (isExec) return true
      const owner = d.assigned_rep_id
      const ownerOk = profile.role === 'rep'
        ? owner === profile.id
        : (!owner || owner === profile.id || teamIds.includes(owner))
      return ownerOk && doctorDivisionAllowed({ role: profile.role, division: profile.division }, d)
    })
    .map(d => d.id)
  if (allowedIds.length === 0) {
    return { success: false, error: 'No active doctors to plan.' }
  }

  try {
    const [{ error: upsertErr }, { error: docErr }] = await Promise.all([
      savePendingPlans(supabase, { tenantId, repId: effectiveRepId, doctorIds: allowedIds, planDate, plannedByRole }),
      // Update doctor follow_up_date
      supabase
        .from('doctors')
        .update({ follow_up_date: planDate })
        .in('id', allowedIds)
        .eq('status', 'active'),
    ])

    if (upsertErr) {
      console.error('Error in batchPlanDoctorsAction daily_plans:', upsertErr)
      return { success: false, error: upsertErr.message }
    }
    if (docErr) console.warn('Batch plan: follow-up dates not updated:', docErr.message)

    trackEventServer('Batch Planned Doctor Visits', effectiveRepId, profile.role, { count: allowedIds.length, planDate }, '/dashboard/planner').catch(() => {})
    logApiMetricServer('/api/planner/batch-plan', 'POST', 200, 80, effectiveRepId, profile.role).catch(() => {})

    revalidatePath('/dashboard/planner')
    revalidatePath('/dashboard')
    return { success: true, count: allowedIds.length }
  } catch (err) {
    console.error('Error in batchPlanDoctorsAction:', err)
    return { success: false, error: getErrorMessage(err) || 'Failed to batch plan visits' }
  }
}
