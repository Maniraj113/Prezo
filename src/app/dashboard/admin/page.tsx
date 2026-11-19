// src/app/dashboard/admin/page.tsx
import { createClient } from '@/lib/supabase/server'
import { requireSession } from '@/lib/auth-server'
import { redirect } from 'next/navigation'
import { AdminClient } from '@/components/admin/AdminClient'

export const dynamic = 'force-dynamic'

export default async function AdminPage() {
  const { profile } = await requireSession()

  // Guard: Only Admin and CEO can access this page
  if (!['admin', 'ceo'].includes(profile.role)) {
    redirect('/dashboard')
  }

  const supabase = await createClient()
  const tenantId = profile.tenant_id

  let announcementsQuery = supabase
    .from('announcements')
    .select('id, title, content, priority, category, created_at, expires_at, is_active, banner_type, icon_type, link_url, link_text, start_date, display_priority, target_role, target_division')
    .order('created_at', { ascending: false })

  let doctorsQuery = supabase
    .from('doctors')
    .select('id, name, specialty, clinic_name, city, area, converted_date, classification')
    .eq('status', 'active')
    .not('converted_date', 'is', null)
    .order('name')

  let inactiveDoctorsQuery = supabase
    .from('doctors')
    .select('id, name, specialty, clinic_name, city, area, division, classification, updated_at')
    .eq('status', 'inactive')
    .order('name')

  if (tenantId) {
    announcementsQuery = announcementsQuery.eq('tenant_id', tenantId)
    doctorsQuery = doctorsQuery.eq('tenant_id', tenantId)
    inactiveDoctorsQuery = inactiveDoctorsQuery.eq('tenant_id', tenantId)
  }

  // Fetch all announcements, committed doctors, and inactive doctors in parallel (Zero-Waterfall)
  const [
    { data: rawAnnouncements },
    { data: rawCommittedDoctors },
    { data: rawInactiveDoctors }
  ] = await Promise.all([
    announcementsQuery,
    doctorsQuery,
    inactiveDoctorsQuery
  ])

  const allAnnouncements = rawAnnouncements || []
  const committedDoctors = rawCommittedDoctors || []
  const inactiveDoctors = rawInactiveDoctors || []

  // Check Division Manager reports permission
  const divReportsRow = allAnnouncements.find(
    (a) => a.category === 'system_config' && a.title === 'CONFIG_DIVISION_MANAGER_REPORTS'
  )
  const isDivisionReportsEnabled = divReportsRow ? (divReportsRow.is_active === 1 || divReportsRow.is_active === true) : false

  // Filter out system_config from public announcements list
  const announcements = allAnnouncements.filter((a) => a.category !== 'system_config')

  return (
    <AdminClient
      initialAnnouncements={announcements}
      initialCommittedDoctors={committedDoctors}
      initialInactiveDoctors={inactiveDoctors}
      userRole={profile.role}
      initialDivisionReportsEnabled={isDivisionReportsEnabled}
    />
  )
}
