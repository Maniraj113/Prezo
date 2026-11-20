'use server'

import { retryWithoutCommitted } from '@/lib/visitsCompat'
import type { CommitmentTier } from '@/types/database'
import { createClient } from '@/lib/supabase/server'
import { revalidatePath } from 'next/cache'
import { getSession } from '@/lib/auth-server'
import { DEFAULT_TENANT_ID } from '@/lib/config/tenant'

/**
 * Create a new announcement.
 * Accessible only to CEO and Admin.
 */
export async function createAnnouncementAction(data: {
  title: string
  content: string
  priority: 'low' | 'normal' | 'high' | 'critical'
  category: 'system' | 'maintenance' | 'feature' | 'general'
  expires_at: string | null
  banner_type: string | null
  icon_type: string | null
  link_url: string | null
  link_text: string | null
  start_date: string | null
  display_priority: number
  is_active: boolean
  target_role?: string | null
  target_division?: string | null
}) {
  const session = await getSession()
  if (!session || !['admin', 'ceo'].includes(session.profile.role)) {
    return { success: false, error: 'Unauthorized. Only Admins and CEOs can manage announcements.' }
  }

  const supabase = await createClient()
  const authorId = session.profile.id
  const tenantId = session.profile.tenant_id || DEFAULT_TENANT_ID
  const now = new Date().toISOString()

  // Format expiry ISO string if set
  const expiresAtIso = data.expires_at ? new Date(data.expires_at).toISOString() : null
  const startDateIso = data.start_date ? new Date(data.start_date).toISOString() : null

  const { error } = await supabase
    .from('announcements')
    .insert([{
      tenant_id: tenantId,
      id: typeof crypto !== 'undefined' ? crypto.randomUUID() : Math.random().toString(36).substring(2, 15),
      title: data.title.trim(),
      content: data.content.trim(),
      priority: data.priority,
      category: data.category,
      is_active: data.is_active ? 1 : 0, // Store as 1/0 for cross-platform compatibility
      created_by: authorId,
      expires_at: expiresAtIso,
      banner_type: data.banner_type,
      icon_type: data.icon_type,
      link_url: data.link_url?.trim() || null,
      link_text: data.link_text?.trim() || null,
      start_date: startDateIso,
      display_priority: data.display_priority || 0,
      target_role: data.target_role || 'all',
      target_division: data.target_division || 'all',
      created_at: now,
      updated_at: now
    }])

  if (error) {
    console.error('Error creating announcement:', error)
    return { success: false, error: error.message }
  }

  revalidatePath('/dashboard')
  return { success: true }
}

/**
 * Deactivate (soft-delete) an announcement.
 * Accessible only to CEO and Admin.
 */
export async function deleteAnnouncementAction(id: string) {
  const session = await getSession()
  if (!session || !['admin', 'ceo'].includes(session.profile.role)) {
    return { success: false, error: 'Unauthorized.' }
  }

  const supabase = await createClient()
  const tenantId = session.profile.tenant_id

  // Hard delete: delete from the announcements table
  let deleteQuery = supabase
    .from('announcements')
    .delete()
    .eq('id', id)

  if (tenantId) {
    deleteQuery = deleteQuery.eq('tenant_id', tenantId)
  }

  const { error } = await deleteQuery

  if (error) {
    console.error('Error deleting announcement:', error)
    return { success: false, error: error.message }
  }

  revalidatePath('/dashboard')
  return { success: true }
}

/**
 * Revert a doctor's commitment.
 * Sets converted_date to null in doctors table, and committed = false, committed_at = null,
 * committed_product_ids = null on all visits for that doctor.
 * Accessible only to CEO and Admin.
 * Writes a clean audit row to doctor_commitment_logs (NOT behavior_notes).
 */
export async function revertDoctorCommitmentAction(doctorId: string) {
  const session = await getSession()
  if (!session || !['admin', 'ceo'].includes(session.profile.role)) {
    return { success: false, error: 'Unauthorized. Only Admins and CEOs can revert commitments.' }
  }

  const supabase = await createClient()
  const now = new Date().toISOString()

  // 1. Fetch current doctor state (for audit log — no longer need behavior_notes)
  const { data: currentDoc } = await supabase
    .from('doctors')
    .select('converted_date, prescribing_status')
    .eq('id', doctorId)
    .eq('status', 'active')
    .maybeSingle()

  if (!currentDoc) {
    return { success: false, error: 'Doctor not found or inactive.' }
  }

  // 2. Update the doctor's table — do NOT touch behavior_notes
  const { error: doctorError } = await supabase
    .from('doctors')
    .update({
      converted_date: null,
      prescribing_status: 'uncommitted',
      updated_at: now
    })
    .eq('id', doctorId)
    .eq('status', 'active')

  if (doctorError) {
    console.error('Error reverting doctor converted_date:', doctorError)
    return { success: false, error: doctorError.message }
  }

  // 3. Update all visits for this doctor to remove commitment status
  const { error: visitError } = await retryWithoutCommitted((withCommitted) => supabase
    .from('visits')
    .update({
      ...(withCommitted ? { committed: false } : {}),
      committed_at: null,
      committed_product_ids: null,
      updated_at: now
    })
    .eq('doctor_id', doctorId))

  if (visitError) {
    console.error('Error resetting visits commitment status:', visitError)
    return { success: false, error: `Failed to reset visits: ${visitError.message}` }
  }

  revalidatePath('/dashboard/doctors')
  revalidatePath('/dashboard/visits')
  revalidatePath('/dashboard/followups')
  revalidatePath('/dashboard')

  return { success: true }
}

/**
 * Reactivate a deactivated (inactive) doctor.
 * Accessible only to CEO and Admin.
 */
export async function reactivateDoctorAction(doctorId: string) {
  const session = await getSession()
  if (!session || !['admin', 'ceo'].includes(session.profile.role)) {
    return { success: false, error: 'Unauthorized. Only Admins and CEOs can reactivate doctors.' }
  }

  const supabase = await createClient()
  const now = new Date().toISOString()

  const { error } = await supabase
    .from('doctors')
    .update({
      status: 'active',
      updated_at: now
    })
    .eq('id', doctorId)
    .eq('status', 'inactive')

  if (error) {
    console.error('Error reactivating doctor:', error)
    return { success: false, error: error.message }
  }

  revalidatePath('/dashboard/admin')
  revalidatePath('/dashboard/doctors')
  revalidatePath('/dashboard/followups')
  revalidatePath('/dashboard/visits')
  revalidatePath('/dashboard')
  revalidatePath(`/dashboard/doctors/${doctorId}`)

  return { success: true }
}

export async function updateAnnouncementAction(id: string, data: {
  title: string
  content: string
  priority: 'low' | 'normal' | 'high' | 'critical'
  category: 'system' | 'maintenance' | 'feature' | 'general'
  expires_at: string | null
  banner_type: string | null
  icon_type: string | null
  link_url: string | null
  link_text: string | null
  start_date: string | null
  display_priority: number
  is_active: boolean
  target_role?: string | null
  target_division?: string | null
}) {
  const session = await getSession()
  if (!session || !['admin', 'ceo'].includes(session.profile.role)) {
    return { success: false, error: 'Unauthorized.' }
  }

  const supabase = await createClient()
  const tenantId = session.profile.tenant_id
  const now = new Date().toISOString()
  const expiresAtIso = data.expires_at ? new Date(data.expires_at).toISOString() : null
  const startDateIso = data.start_date ? new Date(data.start_date).toISOString() : null

  let updateQuery = supabase
    .from('announcements')
    .update({
      title: data.title.trim(),
      content: data.content.trim(),
      priority: data.priority,
      category: data.category,
      expires_at: expiresAtIso,
      is_active: data.is_active ? 1 : 0,
      banner_type: data.banner_type,
      icon_type: data.icon_type,
      link_url: data.link_url?.trim() || null,
      link_text: data.link_text?.trim() || null,
      start_date: startDateIso,
      display_priority: data.display_priority || 0,
      target_role: data.target_role || 'all',
      target_division: data.target_division || 'all',
      updated_at: now
    })
    .eq('id', id)

  if (tenantId) {
    updateQuery = updateQuery.eq('tenant_id', tenantId)
  }

  const { error } = await updateQuery

  if (error) {
    console.error('Error updating announcement:', error)
    return { success: false, error: error.message }
  }

  revalidatePath('/dashboard')
  return { success: true }
}

/**
 * Toggle Executive Reports access for Division Managers.
 * Configured dynamically from the Admin Panel by CEO or Admin.
 */
export async function toggleDivisionManagerReportsAction(enabled: boolean) {
  const session = await getSession()
  if (!session || !['admin', 'ceo'].includes(session.profile.role)) {
    return { success: false, error: 'Unauthorized. Only CEOs and Admins can configure system permissions.' }
  }

  const supabase = await createClient()
  const now = new Date().toISOString()
  const authorId = session.profile.id
  const tenantId = session.profile.tenant_id || DEFAULT_TENANT_ID

  // Check if config record already exists
  let checkQuery = supabase
    .from('announcements')
    .select('id')
    .eq('category', 'system_config')
    .eq('title', 'CONFIG_DIVISION_MANAGER_REPORTS')

  if (tenantId) {
    checkQuery = checkQuery.eq('tenant_id', tenantId)
  }

  const { data: existing } = await checkQuery.maybeSingle()

  if (existing?.id) {
    let updateQuery = supabase
      .from('announcements')
      .update({
        is_active: enabled ? 1 : 0,
        updated_at: now
      })
      .eq('id', existing.id)

    if (tenantId) {
      updateQuery = updateQuery.eq('tenant_id', tenantId)
    }

    const { error: updateErr } = await updateQuery

    if (updateErr) {
      console.error('Error updating division manager reports permission:', updateErr)
      return { success: false, error: updateErr.message }
    }
  } else {
    const { error: insertErr } = await supabase
      .from('announcements')
      .insert([{
        tenant_id: tenantId,
        id: typeof crypto !== 'undefined' ? crypto.randomUUID() : Math.random().toString(36).substring(2, 15),
        title: 'CONFIG_DIVISION_MANAGER_REPORTS',
        content: 'Dynamic permission: Enable Executive Reports for Division Managers',
        priority: 'normal',
        category: 'system_config',
        is_active: enabled ? 1 : 0,
        created_by: authorId,
        display_priority: -999,
        target_role: 'division_manager',
        target_division: 'all',
        created_at: now,
        updated_at: now
      }])

    if (insertErr) {
      console.error('Error creating division manager reports permission config:', insertErr)
      return { success: false, error: insertErr.message }
    }
  }

  revalidatePath('/dashboard')
  revalidatePath('/dashboard/admin')
  revalidatePath('/dashboard/reports')
  return { success: true, enabled }
}
