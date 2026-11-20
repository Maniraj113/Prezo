'use server'
// src/app/dashboard/visits/actions.ts
import { captureVisitSignals } from '@/lib/prezo/captureSignals'
import { retryWithoutCommitted } from '@/lib/visitsCompat'
import { createClient } from '@/lib/supabase/server'
import type { Doctor, VisitReaction } from '@/types/database'
import { revalidatePath } from 'next/cache'
import { trackEventServer, logApiMetricServer } from '@/lib/analytics-server'
import { requireActor, assertTeamAccess, doctorDivisionAllowed } from '@/lib/withAuth'
import { logVisitSchema, updateVisitSchema } from '@/lib/validations/visits'
import { formatZodError } from '@/lib/validations'
import { addDays, IST_OFFSET, todayISTStr } from '@/lib/dates'
import { syncVisitLinks } from '@/services/rollups'
import { getErrorMessage } from '@/lib/utils'
import { getActiveProducts } from '@/services/productService'

export async function logVisitAction(rawInput: {
  doctor_id: string
  rep_id?: string
  reaction: VisitReaction
  products_pushed: string[] | null
  promises: string | null
  next_action: string | null
  personal_notes?: string | null
  follow_up_days: number
  follow_up_time?: string | null
  visit_date?: string | null
  committed?: boolean
  committed_product_ids?: string[] | null
  logged_by_role?: 'rep' | 'manager'
  client_visit_id?: string
  doctor_updates?: { dob?: string | null; anniversary?: string | null; behavior_notes?: string | null }
}) {
  // SEC-03: Verify caller identity
  const auth = await requireActor()
  if ('error' in auth) {
    return { success: false, error: auth.error }
  }
  const { actor } = auth

  // Validate input
  const parseResult = logVisitSchema.safeParse(rawInput)
  if (!parseResult.success) {
    return { success: false, error: formatZodError(parseResult.error) }
  }

  const data = parseResult.data

  // SEC-03: Reps can NEVER spoof another rep_id. Reps always log as themselves.
  const repId = actor.role === 'rep' ? actor.employeeId : (data.rep_id || actor.employeeId)
  const loggedByRole: 'rep' | 'manager' = actor.role === 'rep' ? 'rep' : 'manager'

  // Validate that managers can only log for representatives within their managed team
  if (actor.role !== 'admin' && actor.role !== 'ceo' && actor.role !== 'rep') {
    if (data.rep_id && data.rep_id !== actor.employeeId) {
      const hasRepAccess = await assertTeamAccess(actor, data.rep_id)
      if (!hasRepAccess) {
        return { success: false, error: 'Forbidden: You can only log visits for representatives within your managed team.' }
      }
    }
  }

  const supabase = await createClient()

  // Visits can only be logged for an active doctor of the caller's tenant
  const { data: targetDoc } = await supabase
    .from('doctors')
    .select('id, assigned_rep_id, division')
    .eq('id', data.doctor_id)
    .eq('tenant_id', actor.tenantId)
    .eq('status', 'active')
    .maybeSingle()

  if (!targetDoc) {
    return { success: false, error: 'Doctor not found or inactive.' }
  }

  // Verify doctor belongs to the manager's team / division
  if (actor.role !== 'admin' && actor.role !== 'ceo') {
    const hasDocAccess = await assertTeamAccess(actor, targetDoc.assigned_rep_id)
    if (!hasDocAccess) {
      return { success: false, error: 'Forbidden: You can only log visits for doctors assigned to your managed team.' }
    }
    if (!doctorDivisionAllowed(actor, targetDoc)) {
      return { success: false, error: 'Forbidden: Doctor belongs to a different division.' }
    }
  }

  // Follow-up date/time on the IST calendar (the server clock runs in UTC, so
  // setHours() would have stored 10:00 UTC = 15:30 IST).
  const followUpTime = data.follow_up_time && /^\d{2}:\d{2}$/.test(data.follow_up_time) ? data.follow_up_time : '10:00'
  const followUpDateStr = addDays(todayISTStr(), data.follow_up_days)
  const followUpIso = new Date(`${followUpDateStr}T${followUpTime}:00${IST_OFFSET}`).toISOString()
  const visitDateIso = data.visit_date || new Date().toISOString()
  const commitmentStatus: 'committed' | 'partially_committed' | 'uncommitted' =
    data.commitment_status || (data.committed ? 'committed' : 'uncommitted')
  const isCommitted = commitmentStatus === 'committed'

  const { data: insertedVisits, error } = await retryWithoutCommitted((withCommitted) => supabase.from('visits').insert([{
    ...(data.client_visit_id ? { id: data.client_visit_id } : {}),
    tenant_id: actor.tenantId,
    doctor_id: data.doctor_id,
    rep_id: repId,
    visit_date: visitDateIso,
    reaction: data.reaction,
    products_pushed: data.products_pushed,
    promises: data.promises?.trim() || null,
    next_action: data.next_action?.trim() || null,
    personal_notes: data.personal_notes?.trim() || null,
    follow_up_date: followUpIso,
    ...(withCommitted ? { committed: isCommitted } : {}),
    commitment_status: commitmentStatus,
    committed_at: isCommitted ? new Date().toISOString() : null,
    committed_product_ids: isCommitted ? (data.committed_product_ids || data.products_pushed) : null,
    logged_by_role: loggedByRole,
  }]).select('id, visit_date'))

  if (error) {
    // Offline replay whose first attempt already reached the database
    if (error.code === '23505' && data.client_visit_id) {
      return { success: true, duplicate: true }
    }
    console.error('Visit Logging Error:', error)
    return { success: false, error: error.message }
  }

  const newVisitId = insertedVisits?.[0]?.id || data.client_visit_id || null

  // Personal touch (DOB, anniversary, behaviour notes): only keys the user changed
  const personalUpdates: { dob?: string | null; anniversary?: string | null; behavior_notes?: string | null } = {}
  if (data.doctor_updates) {
    if (data.doctor_updates.dob !== undefined) personalUpdates.dob = data.doctor_updates.dob || null
    if (data.doctor_updates.anniversary !== undefined) personalUpdates.anniversary = data.doctor_updates.anniversary || null
    if (data.doctor_updates.behavior_notes !== undefined) personalUpdates.behavior_notes = data.doctor_updates.behavior_notes?.trim() || null
  }

  // Link the pre-planned visit (if any) and recompute converted_date atomically
  // in the database, and update the doctor's follow-up date, concurrently.
  const [syncResult, { error: doctorUpdateError }] = await Promise.all([
    newVisitId
      ? syncVisitLinks(supabase, newVisitId).then(() => null, (e: unknown) => e)
      : Promise.resolve(null),
    // Follow-up date plus any personal details captured in the visit form, in one update
    supabase
      .from('doctors')
      .update({ follow_up_date: followUpIso, ...personalUpdates })
      .eq('id', data.doctor_id)
      .eq('status', 'active'),
  ])

  if (syncResult) {
    console.error('Visit sync error (daily plan / converted date):', syncResult)
  }
  if (doctorUpdateError) {
    console.warn('Doctor Update Error (follow-up):', doctorUpdateError)
  }

  // Prezo: read the note for facts about the doctor (interests, concerns, events). Never blocks or fails the save.
  void captureVisitSignals(data.doctor_id, newVisitId, data.personal_notes, data.promises, data.next_action)

  // Revalidate relevant paths to update the UI
  trackEventServer('Logged Doctor Visit', repId, loggedByRole, { doctor_id: data.doctor_id, committed: isCommitted }, '/dashboard/visits').catch(() => {})
  logApiMetricServer('/api/visits/log', 'POST', 200, 120, repId, loggedByRole).catch(() => {})

  revalidatePath('/dashboard/planner')
  revalidatePath('/dashboard/visits')
  revalidatePath('/dashboard/doctors')
  revalidatePath('/dashboard/followups')
  revalidatePath('/dashboard')

  return { success: true }
}

export async function updateVisitAction(visitId: string, rawInput: {
  reaction: VisitReaction
  products_pushed: string[] | null
  promises: string | null
  next_action: string | null
  personal_notes?: string | null
  visit_date: string
  committed?: boolean
  commitment_status?: 'committed' | 'partially_committed' | 'uncommitted' | null
  committed_product_ids?: string[] | null
}) {
  // SEC-03: Verify caller
  const auth = await requireActor()
  if ('error' in auth) {
    return { success: false, error: auth.error }
  }
  const { actor } = auth

  const parseResult = updateVisitSchema.safeParse(rawInput)
  if (!parseResult.success) {
    return { success: false, error: formatZodError(parseResult.error) }
  }

  const data = parseResult.data
  const supabase = await createClient()

  // Team and ownership check: Verify caller has permission to edit this visit
  const { data: existingVisit } = await supabase
    .from('visits')
    .select('id, rep_id, doctor_id')
    .eq('id', visitId)
    .single()

  if (!existingVisit) {
    return { success: false, error: 'Visit record not found.' }
  }

  const [hasAccess, { data: activeDoc }] = await Promise.all([
    assertTeamAccess(actor, existingVisit.rep_id),
    supabase.from('doctors').select('id').eq('id', existingVisit.doctor_id).eq('status', 'active').maybeSingle(),
  ])
  if (!hasAccess) {
    return { success: false, error: 'Access denied. You can only edit visits logged by representatives within your managed team.' }
  }
  if (!activeDoc) {
    return { success: false, error: 'Doctor not found or inactive.' }
  }

  const commitmentStatus: 'committed' | 'partially_committed' | 'uncommitted' | undefined =
    data.commitment_status !== undefined
      ? (data.commitment_status || 'uncommitted')
      : data.committed !== undefined
        ? (data.committed ? 'committed' : 'uncommitted')
        : undefined
  const isCommitted = commitmentStatus ? commitmentStatus === 'committed' : data.committed === true

  const { error } = await retryWithoutCommitted((withCommitted) => supabase
    .from('visits')
    .update({
      visit_date: data.visit_date,
      reaction: data.reaction,
      products_pushed: data.products_pushed,
      promises: data.promises?.trim() || null,
      next_action: data.next_action?.trim() || null,
      personal_notes: data.personal_notes?.trim() || null,
      ...(withCommitted ? { committed: isCommitted } : {}),
      ...(commitmentStatus ? { commitment_status: commitmentStatus } : {}),
      committed_product_ids: isCommitted ? (data.committed_product_ids || data.products_pushed) : null,
      updated_at: new Date().toISOString()
    })
    .eq('id', visitId))

  if (error) {
    console.error('Visit Update Error:', error)
    return { success: false, error: error.message }
  }

  // Re-link the daily plan and recompute converted_date in one database transaction
  try {
    await syncVisitLinks(supabase, visitId)
  } catch (syncErr) {
    console.error('Visit sync error (daily plan / converted date):', syncErr)
  }

  revalidatePath('/dashboard/visits')
  revalidatePath('/dashboard/doctors')
  revalidatePath('/dashboard/followups')
  revalidatePath('/dashboard')

  return { success: true }
}

/**
 * V-05 & G-06: Quick visit logging context for bottom sheet (Sub-100ms SLA, Lean Column Projection)
 */
export async function getQuickLogContextAction() {
  const auth = await requireActor()
  if ('error' in auth) {
    return { success: false, error: auth.error, plannedDoctors: [], recentDoctors: [], products: [] }
  }
  const { actor } = auth
  const supabase = await createClient()
  const todayStr = todayISTStr()

  try {
    // 1. Planned doctors today
    const { data: plans } = await supabase
      .from('daily_plans')
      .select('doctor_id, doctors!inner(id, name, specialty, area, city, converted_date, prescribing_status, classification)')
      .eq('tenant_id', actor.tenantId)
      .eq('rep_id', actor.employeeId)
      .eq('plan_date', todayStr)
      .eq('doctors.status', 'active')
      .limit(15)

    // 2. Recent visited doctors (last 10 visits)
    const { data: recentVisits } = await supabase
      .from('visits')
      .select('doctor_id, doctors!inner(id, name, specialty, area, city, converted_date, prescribing_status, classification)')
      .eq('tenant_id', actor.tenantId)
      .eq('rep_id', actor.employeeId)
      .eq('doctors.status', 'active')
      .order('visit_date', { ascending: false })
      .limit(10)

    // 3. Active products scoped to actor's division (all products for Kerala/Karnataka/execs)
    const prods = await getActiveProducts(actor.division, actor.tenantId)

    // Embedded doctor rows (relations are not described in the generated types)
    type QuickDoc = Pick<Doctor, 'id' | 'name' | 'specialty' | 'area' | 'city' | 'converted_date' | 'prescribing_status' | 'classification'>
    type WithDoc = { doctor_id: string; doctors: QuickDoc | null }

    const plannedDocs: QuickDoc[] = []
    const plannedIds = new Set<string>()
    ;((plans || []) as unknown as WithDoc[]).forEach(p => {
      if (p.doctors && !plannedIds.has(p.doctors.id)) {
        plannedDocs.push(p.doctors)
        plannedIds.add(p.doctors.id)
      }
    })

    const recentDocs: QuickDoc[] = []
    const recentIds = new Set<string>()
    ;((recentVisits || []) as unknown as WithDoc[]).forEach(v => {
      if (v.doctors && !plannedIds.has(v.doctors.id) && !recentIds.has(v.doctors.id)) {
        recentDocs.push(v.doctors)
        recentIds.add(v.doctors.id)
      }
    })

    return {
      success: true,
      plannedDoctors: plannedDocs,
      recentDoctors: recentDocs,
      products: prods || []
    }
  } catch (err) {
    console.error('Error in getQuickLogContextAction:', err)
    return {
      success: false,
      error: getErrorMessage(err),
      plannedDoctors: [],
      recentDoctors: [],
      products: []
    }
  }
}

/**
 * Personal details for the visit form's "Personal touch" section, loaded only
 * when the user opens it and the caller's doctor record did not include them.
 */
export async function getDoctorPersonalAction(doctorId: string): Promise<
  { success: true; dob: string | null; anniversary: string | null; behavior_notes: string | null } | { success: false; error: string }
> {
  const auth = await requireActor()
  if ('error' in auth) return { success: false, error: auth.error || 'Unauthorized' }
  if (!/^[0-9a-f-]{36}$/i.test(doctorId)) return { success: false, error: 'Invalid doctor ID' }
  const supabase = await createClient()
  const { data, error } = await supabase
    .from('doctors')
    .select('dob, anniversary, behavior_notes')
    .eq('id', doctorId)
    .eq('tenant_id', auth.actor.tenantId)
    .eq('status', 'active')
    .maybeSingle()
  if (error) return { success: false, error: error.message }
  return { success: true, dob: data?.dob ?? null, anniversary: data?.anniversary ?? null, behavior_notes: data?.behavior_notes ?? null }
}
