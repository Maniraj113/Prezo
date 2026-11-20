'use server'

import { backfillInterests } from '@/lib/prezo/captureSignals'
import { retryWithoutCommitted } from '@/lib/visitsCompat'
import type { Database, Doctor, DoctorSaleDetail, DoctorVisitDetail, RepOption } from '@/types/database'
import { fetchAllWithPagination } from '@/lib/db-utils'
import { createClient } from '@/lib/supabase/server'
import { revalidatePath } from 'next/cache'
import { trackEventServer, logApiMetricServer } from '@/lib/analytics-server'
import { requireActor, assertTeamAccess, doctorDivisionAllowed } from '@/lib/withAuth'
import { updateDoctorSchema, onboardDoctorSchema } from '@/lib/validations/doctors'
import { formatZodError } from '@/lib/validations'
import { todayISTStr } from '@/lib/dates'
import { getErrorMessage } from '@/lib/utils'
import { normalizeSpecialty } from '@/lib/specialties'
import { formatDoctorName } from '@/lib/doctorName'
import { repBelongsToDivision } from './onboardChecks'

/** Registration numbers are stored in CAPITALS with single spaces, so one number has one spelling. */
function cleanRegistrationNo(value: string | null | undefined): string | null {
  const v = (value ?? '').trim().replace(/\s+/g, ' ').toUpperCase()
  return v || null
}

/** Postgres unique violation on uq_doctors_registration_no (migration v36). */
function isDuplicateRegistration(error: { code?: string; message?: string }): boolean {
  return error.code === '23505' && (error.message || '').includes('uq_doctors_registration_no')
}
const DUPLICATE_REGISTRATION = 'Another active doctor already has this registration number.'

export async function updateDoctorAction(id: string, rawData: {
  name?: string,
  assigned_rep_id?: string | null,
  dob?: string | null,
  anniversary?: string | null,
  phone?: string | null,
  specialty?: string | null,
  clinic_name?: string | null,
  clinic_address?: string | null,
  registration_no?: string | null,
  area?: string | null,
  city?: string | null,
  behavior_notes?: string | null,
  follow_up_date?: string | null,
  status?: 'active' | 'inactive',
  planned_by_role?: string | null,
  converted_date?: string | null,
  classification?: 'focus' | 'core' | 'non_prescriber' | null
}) {
  const auth = await requireActor()
  if ('error' in auth) {
    return { success: false, error: auth.error }
  }
  const { actor } = auth

  const parseResult = updateDoctorSchema.safeParse(rawData)
  if (!parseResult.success) {
    return { success: false, error: formatZodError(parseResult.error) }
  }

  const data = parseResult.data
  const supabase = await createClient()

  // Fetch existing doctor to verify ownership and team boundaries
  const { data: existingDoctor } = await supabase
    .from('doctors')
    .select('id, assigned_rep_id, division')
    .eq('id', id)
    .eq('status', 'active')
    .maybeSingle()

  if (!existingDoctor) {
    return { success: false, error: 'Doctor not found or inactive.' }
  }

  // Non-global roles must have team-level authorization to update this doctor
  const hasAccess = await assertTeamAccess(actor, existingDoctor.assigned_rep_id)
  if (!hasAccess) {
    return { success: false, error: 'Access denied. You can only update doctors assigned to your managed team.' }
  }

  // Non-global roles must also belong to the doctor's division
  if (actor.role !== 'admin' && actor.role !== 'ceo') {
    if (!doctorDivisionAllowed(actor, existingDoctor)) {
      return { success: false, error: 'Access denied. Doctor belongs to a different division.' }
    }
  }

  // Reps and Area Managers cannot modify classification; only CEO and Admin can
  if (data.classification !== undefined && actor.role !== 'admin' && actor.role !== 'ceo') {
    delete (data as Record<string, unknown>).classification
  }
  if (actor.role === 'rep') {
    if (data.assigned_rep_id && data.assigned_rep_id !== actor.employeeId) {
      return { success: false, error: 'Medical Reps cannot reassign doctors to other representatives.' }
    }
  } else if (actor.role !== 'admin' && actor.role !== 'ceo') {
    // Managers can only reassign to reps within their own managed team
    if (data.assigned_rep_id && data.assigned_rep_id !== existingDoctor.assigned_rep_id) {
      const targetAccess = await assertTeamAccess(actor, data.assigned_rep_id)
      if (!targetAccess) {
        return { success: false, error: 'Forbidden: Target representative is outside your managed team.' }
      }
    }
  }

  // Sanitize data: convert empty strings to null
  const sanitizedData = Object.fromEntries(
    Object.entries(data).map(([key, value]) => [key, value === '' ? null : value])
  )

  if (data.registration_no !== undefined) sanitizedData.registration_no = cleanRegistrationNo(data.registration_no)
  if (data.specialty !== undefined) sanitizedData.specialty = normalizeSpecialty(data.specialty)
  if (data.name !== undefined) sanitizedData.name = formatDoctorName(data.name)

  // A non-prescriber cannot simultaneously be a committed prescriber
  if (data.classification === 'non_prescriber') {
    sanitizedData.converted_date = null
    sanitizedData.prescribing_status = 'uncommitted'
  }

  // Explicitly set updated_at for synchronization
  sanitizedData.updated_at = new Date().toISOString()

  const { error } = await supabase
    .from('doctors')
    .update(sanitizedData as Database['public']['Tables']['doctors']['Update'])
    .eq('id', id)
    .eq('status', 'active')

  // Prezo: when the rep edits the interest / behaviour note, record the interests it mentions. Never blocks the save.
  if (!error && data.behavior_notes) void backfillInterests(id, { force: true })

  if (error) {
    console.error('Error updating doctor:', error)
    logApiMetricServer('/api/doctors/update', 'POST', 500, 150, null, null, error.message).catch(() => {})
    return { success: false, error: isDuplicateRegistration(error) ? DUPLICATE_REGISTRATION : error.message }
  }

  trackEventServer('Updated Doctor Details', data.assigned_rep_id || actor.employeeId, actor.role, { doctor_id: id }, '/dashboard/doctors').catch(() => {})
  logApiMetricServer('/api/doctors/update', 'POST', 200, 110, data.assigned_rep_id || actor.employeeId, actor.role).catch(() => {})

  revalidatePath('/dashboard/doctors')
  revalidatePath('/dashboard/followups')
  revalidatePath('/dashboard/visits')
  revalidatePath('/dashboard')
  revalidatePath(`/dashboard/doctors/${id}`)
  return { success: true }
}

export async function deleteDoctorAction(id: string) {
  // Only the CEO and admin can deactivate a doctor
  const auth = await requireActor({ roles: ['ceo', 'admin'] })
  if ('error' in auth) {
    return { success: false, error: auth.error }
  }
  const { actor } = auth

  const supabase = await createClient()

  // Verify doctor exists and actor has team-level permission
  const { data: existingDoctor } = await supabase
    .from('doctors')
    .select('id, assigned_rep_id')
    .eq('id', id)
    .eq('status', 'active')
    .maybeSingle()

  if (!existingDoctor) {
    return { success: false, error: 'Doctor not found or inactive.' }
  }

  const { error } = await supabase
    .from('doctors')
    .update({ status: 'inactive', updated_at: new Date().toISOString() })
    .eq('id', id)
    .eq('status', 'active')

  if (error) {
    console.error('Error deactivating doctor:', error)
    logApiMetricServer('/api/doctors/delete', 'POST', 500, 140, null, null, error.message).catch(() => {})
    return { success: false, error: error.message }
  }

  trackEventServer('Deactivated Doctor', actor.employeeId, actor.role, { doctor_id: id }, '/dashboard/doctors').catch(() => {})
  logApiMetricServer('/api/doctors/delete', 'POST', 200, 90, actor.employeeId, actor.role).catch(() => {})

  revalidatePath('/dashboard/doctors')
  revalidatePath('/dashboard/followups')
  revalidatePath('/dashboard/visits')
  revalidatePath('/dashboard')
  revalidatePath(`/dashboard/doctors/${id}`)
  return { success: true }
}

export async function onboardDoctorAction(rawData: {
  name: string
  specialty?: string | null
  clinic_name?: string | null
  clinic_address?: string | null
  registration_no?: string | null
  area?: string | null
  city?: string | null
  phone?: string | null
  interests?: string[]
  behavior_notes?: string | null
  assigned_rep_id?: string | null
  dob?: string | null
  anniversary?: string | null
  division: string
  converted_date?: string | null
  classification?: 'focus' | 'core' | 'non_prescriber' | null
}) {
  const auth = await requireActor()
  if ('error' in auth) {
    return { success: false, error: auth.error }
  }
  const { actor } = auth

  const parseResult = onboardDoctorSchema.safeParse(rawData)
  if (!parseResult.success) {
    return { success: false, error: formatZodError(parseResult.error) }
  }

  const data = parseResult.data
  const supabase = await createClient()

  // 1. Sanitize fields
  const name = formatDoctorName(data.name)
  const phone = data.phone?.trim() || null
  const clinic_name = data.clinic_name?.trim() || null
  const area = data.area?.trim() || null
  const city = data.city?.trim() || null
  const specialty = normalizeSpecialty(data.specialty)
  const behavior_notes = data.behavior_notes?.trim() || null

  // If rep, assign to self and use self division
  const assignedRepId = actor.role === 'rep' ? actor.employeeId : (data.assigned_rep_id || actor.employeeId)
  const division = data.division || actor.division

  // Validate team and division boundaries for managers
  if (actor.role !== 'admin' && actor.role !== 'ceo' && actor.role !== 'rep') {
    if (assignedRepId && assignedRepId !== actor.employeeId) {
      const hasAccess = await assertTeamAccess(actor, assignedRepId)
      if (!hasAccess) {
        return { success: false, error: 'Forbidden: You can only assign doctors to representatives within your managed team.' }
      }
    }
    if (division && division.toLowerCase() !== (actor.division || '').toLowerCase()) {
      return { success: false, error: 'Forbidden: You can only onboard doctors into your assigned division.' }
    }
  }

  if (assignedRepId && assignedRepId !== actor.employeeId && division && !(await repBelongsToDivision(supabase, actor.tenantId, assignedRepId, division))) return { success: false, error: 'The representative must belong to the same division as the doctor.' }

  // 2. Perform duplicate checks in active doctors
  if (phone) {
    const { data: duplicatePhone, error: phoneErr } = await supabase
      .from('doctors')
      .select('id, name')
      .eq('tenant_id', actor.tenantId)
      .eq('phone', phone)
      .eq('status', 'active')
      .limit(1)

    if (phoneErr) {
      console.error('Error checking duplicate phone:', phoneErr)
    }

    if (duplicatePhone && duplicatePhone.length > 0) {
      return {
        success: false,
        error: `A doctor with contact phone "${phone}" is already onboarded (${duplicatePhone[0].name}).`
      }
    }
  }

  // Pushdown duplicate check to SQL by name & tenant instead of downloading all doctors
  const { data: existingDoctors, error: listErr } = await supabase
    .from('doctors')
    .select('id, name, clinic_name, area')
    .eq('tenant_id', actor.tenantId)
    .eq('status', 'active')
    .ilike('name', name.trim())
    .limit(5)

  if (listErr) {
    console.error('Error listing doctors for duplicate check:', listErr)
  }

  if (existingDoctors && existingDoctors.length > 0) {
    const isDuplicate = existingDoctors.some((doc) => {
      const nameMatch = doc.name.toLowerCase() === name.toLowerCase()
      const clinicMatch = clinic_name && doc.clinic_name && doc.clinic_name.toLowerCase() === clinic_name.toLowerCase()
      const areaMatch = area && doc.area && doc.area.toLowerCase() === area.toLowerCase()
      return nameMatch && (clinicMatch || areaMatch)
    })

    if (isDuplicate) {
      return {
        success: false,
        error: `A doctor named "${name}" with the same clinic or area is already onboarded.`
      }
    }
  }

  // 3. Insert new doctor with tenant_id
  const now = new Date().toISOString()
  const classification = (actor.role === 'admin' || actor.role === 'ceo') && data.classification
    ? data.classification
    : 'core'

  const { error } = await supabase.from('doctors').insert([{
    tenant_id: actor.tenantId,
    name,
    specialty,
    clinic_name,
    clinic_address: data.clinic_address?.trim() || null,
    registration_no: cleanRegistrationNo(data.registration_no),
    area,
    city,
    phone,
    interests: data.interests || [],
    behavior_notes,
    assigned_rep_id: assignedRepId,
    status: 'active',
    classification,
    follow_up_date: null,
    dob: data.dob || null,
    anniversary: data.anniversary || null,
    division,
    converted_date: data.converted_date || null,
    created_at: now,
    updated_at: now
  }])

  if (error) {
    console.error('Error inserting doctor:', error)
    logApiMetricServer('/api/doctors/onboard', 'POST', 500, 160, assignedRepId, null, error.message).catch(() => {})
    return { success: false, error: isDuplicateRegistration(error) ? DUPLICATE_REGISTRATION : error.message }
  }

  trackEventServer('Onboarded New Doctor', assignedRepId, actor.role, { name, division }, '/dashboard/doctors').catch(() => {})
  logApiMetricServer('/api/doctors/onboard', 'POST', 200, 120, assignedRepId, actor.role).catch(() => {})

  revalidatePath('/dashboard/doctors')
  revalidatePath('/dashboard/followups')
  return { success: true }
}

export async function reassignAllDoctorsAction(fromRepId: string, toRepId: string | null) {
  // SEC-03: Restrict bulk reassignment to managers and executives
  const auth = await requireActor({ roles: ['area_manager', 'division_manager', 'admin', 'ceo'] })
  if ('error' in auth) {
    return { success: false, error: auth.error }
  }

  const { getTeamMemberIds } = await import('@/lib/withAuth')
  const allowedMemberIds = await getTeamMemberIds(auth.actor)

  // Non-CEO/Admin managers can only reassign reps within their own team
  if (auth.actor.role !== 'admin' && auth.actor.role !== 'ceo') {
    if (!allowedMemberIds.includes(fromRepId)) {
      return { success: false, error: 'Forbidden: You can only reassign representatives within your managed team.' }
    }
    if (toRepId && !allowedMemberIds.includes(toRepId)) {
      return { success: false, error: 'Forbidden: Target representative is outside your managed team.' }
    }
  }

  const supabase = await createClient()

  const { error } = await supabase
    .from('doctors')
    .update({
      assigned_rep_id: toRepId,
      updated_at: new Date().toISOString()
    })
    .eq('assigned_rep_id', fromRepId)
    .eq('status', 'active')

  if (error) {
    console.error('Error reassigning doctors in bulk:', error)
    logApiMetricServer('/api/doctors/reassign', 'POST', 500, 180, fromRepId, null, error.message).catch(() => {})
    return { success: false, error: error.message }
  }

  trackEventServer('Reassigned Doctors Bulk', fromRepId, auth.actor.role, { to_rep_id: toRepId }, '/dashboard/doctors').catch(() => {})
  logApiMetricServer('/api/doctors/reassign', 'POST', 200, 130, fromRepId, auth.actor.role).catch(() => {})

  revalidatePath('/dashboard/doctors')
  revalidatePath('/dashboard/followups')
  revalidatePath('/dashboard/visits')
  revalidatePath('/dashboard')
  return { success: true }
}

export async function bulkAssignDoctorsToRepAction(sourceRepId: string | null, targetRepId: string) {
  // SEC-03: Restrict bulk reassignment to managers and executives
  const auth = await requireActor({ roles: ['area_manager', 'division_manager', 'admin', 'ceo'] })
  if ('error' in auth) {
    return { success: false, error: auth.error }
  }

  const { getTeamMemberIds } = await import('@/lib/withAuth')
  const allowedMemberIds = await getTeamMemberIds(auth.actor)

  // Non-CEO/Admin managers can only assign doctors to reps within their own team
  if (auth.actor.role !== 'admin' && auth.actor.role !== 'ceo') {
    if (sourceRepId && !allowedMemberIds.includes(sourceRepId)) {
      return { success: false, error: 'Forbidden: Source representative is outside your managed team.' }
    }
    if (!allowedMemberIds.includes(targetRepId)) {
      return { success: false, error: 'Forbidden: Target representative is outside your managed team.' }
    }
  }

  const supabase = await createClient()

  let query = supabase.from('doctors').update({
    assigned_rep_id: targetRepId,
    updated_at: new Date().toISOString()
  }).eq('status', 'active')

  if (sourceRepId) {
    query = query.eq('assigned_rep_id', sourceRepId)
  } else {
    query = query.is('assigned_rep_id', null)
  }

  const { error } = await query

  if (error) {
    console.error('Error bulk assigning doctors to new rep:', error)
    logApiMetricServer('/api/doctors/bulk-assign', 'POST', 500, 170, targetRepId, null, error.message).catch(() => {})
    return { success: false, error: error.message }
  }

  trackEventServer('Bulk Assigned Doctors', targetRepId, auth.actor.role, { sourceRepId }, '/dashboard/doctors').catch(() => {})
  logApiMetricServer('/api/doctors/bulk-assign', 'POST', 200, 140, targetRepId, auth.actor.role).catch(() => {})

  revalidatePath('/dashboard/doctors')
  revalidatePath('/dashboard/followups')
  revalidatePath('/dashboard/visits')
  revalidatePath('/dashboard')
  return { success: true }
}

export async function updateDoctorCommitmentStateAction(
  doctorId: string,
  newTier: 'committed' | 'partially_committed' | 'uncommitted',
  reason?: string
) {
  const auth = await requireActor()
  if ('error' in auth) {
    return { success: false, error: auth.error }
  }
  const { actor } = auth

  const supabase = await createClient()

  // SEC-03: Enforce ownership / team scoping for commitment updates
  const { data: doc } = await supabase
    .from('doctors')
    .select('id, converted_date, prescribing_status, assigned_rep_id')
    .eq('id', doctorId)
    .eq('status', 'active')
    .maybeSingle()

  if (!doc) {
    return { success: false, error: 'Doctor not found or inactive.' }
  }

  if (actor.role === 'rep' && doc.assigned_rep_id !== actor.employeeId) {
    return { success: false, error: 'Forbidden: You can only update commitment status for doctors in your own headquarters.' }
  }

  if (actor.role === 'area_manager' || actor.role === 'division_manager') {
    const { getTeamMemberIds } = await import('@/lib/withAuth')
    const teamMemberIds = await getTeamMemberIds(actor)
    if (doc.assigned_rep_id && !teamMemberIds.includes(doc.assigned_rep_id)) {
      return { success: false, error: 'Forbidden: You can only update commitment status for doctors in your managed team.' }
    }
  }

  const nowIso = new Date().toISOString()
  const todayDateStr = todayISTStr()

  const updatePayload: Database['public']['Tables']['doctors']['Update'] = {
    prescribing_status: newTier,
    updated_at: nowIso
  }

  if (newTier === 'committed') {
    updatePayload.converted_date = doc?.converted_date || todayDateStr
  } else if (newTier === 'partially_committed') {
    updatePayload.converted_date = doc?.converted_date || todayDateStr
  } else if (newTier === 'uncommitted') {
    updatePayload.converted_date = null

    // Reset visits commitment flags for this doctor
    await retryWithoutCommitted((withCommitted) => supabase
      .from('visits')
      .update({
        ...(withCommitted ? { committed: false } : {}),
        committed_at: null,
        committed_product_ids: null,
        updated_at: nowIso
      })
      .eq('doctor_id', doctorId))
  }

  const { error } = await supabase
    .from('doctors')
    .update(updatePayload)
    .eq('id', doctorId)
    .eq('status', 'active')

  if (error) {
    console.error('Error updating doctor commitment state:', error)
    return { success: false, error: error.message }
  }

  revalidatePath('/dashboard/doctors')
  revalidatePath('/dashboard/reports')
  revalidatePath('/dashboard/visits')
  revalidatePath('/dashboard/followups')
  revalidatePath('/dashboard/planner')
  revalidatePath('/dashboard')
  revalidatePath(`/dashboard/doctors/${doctorId}`)

  return { success: true, updatedConvertedDate: updatePayload.converted_date ?? null }
}

export async function getDoctorProfileDetailsAction(
  doctorId: string,
  _userRole?: string,
  _currentUserId?: string
) {
  try {
    const auth = await requireActor()
    if ('error' in auth) {
      return { success: false, error: auth.error }
    }
    const { actor } = auth

    // SEC-03: Always use the verified actor identity, never trust caller-supplied parameters
    const verifiedRole = actor.role
    const verifiedUserId = actor.employeeId

    const supabase = await createClient()

    // 1. Fetch fresh doctor details with assigned employee metadata
    const { data: freshDoc, error: docError } = await supabase
      .from('doctors')
      .select(`
        *,
        employees:assigned_rep_id (
          id,
          name,
          employee_id,
          headquarters,
          phone,
          role,
          division
        )
      `)
      .eq('id', doctorId)
      .eq('status', 'active')
      .maybeSingle()

    if (docError) {
      console.error('Error in getDoctorProfileDetailsAction (doctor):', docError)
      return { success: false, error: docError.message }
    }
    if (!freshDoc) {
      return { success: false, error: 'Doctor not found or inactive.' }
    }

    // 2. Fetch fresh visit history scoped by verified role
    let query = supabase
      .from('visits')
      .select(`
        *,
        employees (
          name
        )
      `)
      .eq('doctor_id', doctorId)
      .order('visit_date', { ascending: false })

    if (verifiedRole === 'rep') {
      query = query.eq('rep_id', verifiedUserId).eq('logged_by_role', 'rep')
    } else if (!['admin', 'division_manager', 'ceo'].includes(verifiedRole)) {
      const { data: directReports } = await supabase
        .from('employees')
        .select('id')
        .eq('manager_id', verifiedUserId)

      const teamIds = ((directReports as { id: string }[]) || []).map(r => r.id)
      query = query.in('rep_id', [...teamIds, verifiedUserId])
    }

    // 3. Fetch sales logs for this doctor
    const salesPromise = supabase
      .from('sales_logs')
      .select(`
        *,
        employees (
          name
        ),
        products (
          name,
          mrp,
          category
        )
      `)
      .eq('doctor_id', doctorId)
      .order('log_date', { ascending: false })

    const [{ data: freshVisits, error: visitsError }, { data: freshSales, error: salesError }] = await Promise.all([
      query,
      salesPromise
    ])

    // Embedded relations are not described in the generated types, so name the shapes here
    return {
      success: true,
      doctor: freshDoc as unknown as Doctor & { employees: RepOption | null },
      visits: (freshVisits || []) as unknown as DoctorVisitDetail[],
      salesLogs: (freshSales || []) as unknown as DoctorSaleDetail[]
    }
  } catch (err) {
    console.error('Error in getDoctorProfileDetailsAction:', err)
    return { success: false, error: getErrorMessage(err) }
  }
}

export interface RawDoctorImportRow {
  name: string
  specialty?: string | null
  clinic_name?: string | null
  city?: string | null
  area?: string | null
  phone?: string | null
  division?: string | null
  headquarters?: string | null
  territory?: string | null
  rep_employee_id?: string | null
  classification?: 'core' | 'focus' | 'non_prescriber' | null
  registration_no?: string | null
  clinic_address?: string | null
}

export async function bulkImportDoctorsAction(rows: RawDoctorImportRow[]) {
  try {
    const auth = await requireActor({ roles: ['division_manager', 'admin', 'ceo'] })
    if ('error' in auth) {
      return { success: false, error: auth.error }
    }
    const { actor } = auth

    const supabase = await createClient()

    if (!Array.isArray(rows) || rows.length === 0) {
      return { success: false, error: 'No doctor records provided for import.' }
    }

    // 1 & 2. Fetch employees (rep mapping) and existing doctors (duplicate check)
    // concurrently and in full — a single request is capped at 1,000 rows, which
    // let duplicates of older doctors slip through.
    type ImportRep = { id: string; employee_id: string | null; name: string; headquarters: string | null; territory?: string | null; division: string | null }
    type ExistingDoctor = { id: string; name: string; clinic_name: string | null; assigned_rep_id: string | null; headquarters: string | null; registration_no: string | null; territory?: string | null }
    const [employeesData, existingDoctorsData] = await Promise.all([
      fetchAllWithPagination<ImportRep>(() =>
        supabase
          .from('employees')
          .select('id, employee_id, name, headquarters, division')
          .eq('tenant_id', actor.tenantId)
      ),
      fetchAllWithPagination<ExistingDoctor>(() =>
        supabase
          .from('doctors')
          .select('id, name, clinic_name, assigned_rep_id, headquarters, registration_no')
          .eq('tenant_id', actor.tenantId)
          .eq('status', 'active')
      ),
    ])

    const employees = employeesData
    const repByEmpId = new Map<string, ImportRep>()
    const repByName = new Map<string, ImportRep>()

    employees.forEach(e => {
      if (e.employee_id) repByEmpId.set(e.employee_id.trim().toLowerCase(), e)
      if (e.name) repByName.set(e.name.trim().toLowerCase(), e)
    })

    const existingKeys = new Set<string>()
    // A registration number belongs to one doctor: rows that repeat one are skipped as duplicates
    const existingRegs = new Set<string>()
    ;existingDoctorsData.forEach((d) => {
      const docName = formatDoctorName(d.name).toLowerCase()
      const clinic = (d.clinic_name || '').trim().toLowerCase()
      const repId = d.assigned_rep_id || ''
      existingKeys.add(`${docName}|${clinic}|${repId}`)
      const reg = cleanRegistrationNo(d.registration_no)
      if (reg) existingRegs.add(reg.replace(/\s+/g, ''))
    })

    // 3. Process and normalize incoming rows
    const toInsert: Database['public']['Tables']['doctors']['Insert'][] = []
    let duplicateCount = 0
    const nowIso = new Date().toISOString()

    for (const row of rows) {
      if (!row.name || !row.name.trim()) continue

      const cleanName = formatDoctorName(row.name)
      const cleanClinic = (row.clinic_name || '').trim()

      let matchedRep: ImportRep | null = null
      if (row.rep_employee_id) {
        matchedRep = repByEmpId.get(row.rep_employee_id.trim().toLowerCase()) || null
      }
      if (!matchedRep && row.rep_employee_id) {
        matchedRep = repByName.get(row.rep_employee_id.trim().toLowerCase()) || null
      }

      const assignedRepId = matchedRep?.id || null
      const repEmpId = matchedRep?.employee_id || row.rep_employee_id || null
      const headquarters = row.headquarters?.trim() || row.territory?.trim() || matchedRep?.headquarters || matchedRep?.territory || null
      const division = row.division?.trim() || matchedRep?.division || actor.division

      const dedupeKey = `${cleanName.toLowerCase()}|${cleanClinic.toLowerCase()}|${assignedRepId || ''}`
      if (existingKeys.has(dedupeKey)) {
        duplicateCount++
        continue
      }
      const registrationNo = cleanRegistrationNo(row.registration_no)
      if (registrationNo) {
        const regKey = registrationNo.replace(/\s+/g, '')
        if (existingRegs.has(regKey)) {
          duplicateCount++
          continue
        }
        existingRegs.add(regKey)
      }
      existingKeys.add(dedupeKey)

      const classification = ['core', 'focus', 'non_prescriber'].includes(row.classification as string)
        ? row.classification
        : 'non_prescriber'

      toInsert.push({
        id: crypto.randomUUID(),
        tenant_id: actor.tenantId,
        name: cleanName,
        specialty: row.specialty?.trim() || 'General',
        clinic_name: cleanClinic || 'Clinic',
        city: row.city?.trim() || 'City',
        area: row.area?.trim() || null,
        clinic_address: row.clinic_address?.trim() || null,
        registration_no: registrationNo,
        phone: row.phone?.trim() || null,
        division,
        headquarters,
        assigned_rep_id: assignedRepId,
        rep_employee_id: repEmpId,
        classification,
        status: 'active',
        source_system: 'bulk_onboarding',
        created_at: nowIso,
        updated_at: nowIso
      })
    }

    if (toInsert.length === 0) {
      return {
        success: true,
        count: 0,
        duplicates: duplicateCount,
        message: duplicateCount > 0 ? `All ${duplicateCount} doctors already exist in database.` : 'No valid doctors to import.'
      }
    }

    // 4. Batch insert (chunks of 100)
    const chunkSize = 100
    for (let i = 0; i < toInsert.length; i += chunkSize) {
      const chunk = toInsert.slice(i, i + chunkSize)
      const { error: insertErr } = await supabase
        .from('doctors')
        .insert(chunk)

      if (insertErr) {
        console.error('Error during bulk doctor insertion chunk:', insertErr)
        return { success: false, error: insertErr.message }
      }
    }

    revalidatePath('/dashboard/doctors')
    revalidatePath('/dashboard/followups')
    revalidatePath('/dashboard/planner')
    revalidatePath('/dashboard/command-center')

    return {
      success: true,
      count: toInsert.length,
      duplicates: duplicateCount,
      message: `Successfully onboarded ${toInsert.length} doctors (${duplicateCount} existing duplicates skipped).`
    }
  } catch (err) {
    console.error('Error in bulkImportDoctorsAction:', err)
    return { success: false, error: getErrorMessage(err) }
  }
}
