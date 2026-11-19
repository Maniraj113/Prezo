import { DashboardShell } from '@/components/layout/DashboardShell'
import { requireSession } from '@/lib/auth-server'
import { createClient } from '@/lib/supabase/server'
import { AnnouncementPopup } from '@/components/dashboard/AnnouncementPopup'
import { canAccessOpsMonitor } from '@/lib/opsMonitor'

export const dynamic = 'force-dynamic'

export default async function DashboardLayout({ children }: { children: React.ReactNode }) {
  const supabase = await createClient()

  // Run session check and active announcements query in parallel to prevent network waterfalls
  const sessionPromise = requireSession()
  const announcementsPromise = supabase
    .from('announcements')
    .select('*')
    .eq('is_active', 1)
    .order('created_at', { ascending: false })

  const [{ profile }, { data: rawAnn }] = await Promise.all([sessionPromise, announcementsPromise])

  const now = new Date()

  // Dynamic system permission: Check if Division Managers are allowed to view Executive Reports
  const allowDivisionManagerReports = (rawAnn || []).some(
    (a) => a.category === 'system_config' && a.title === 'CONFIG_DIVISION_MANAGER_REPORTS' && (a.is_active === 1 || a.is_active === true)
  )

  const activeAnnouncements = (rawAnn || []).filter((a) => {
    // System configurations are internal permissions and must NEVER be rendered as announcements
    if (a.category === 'system_config') return false

    const isExpired = a.expires_at ? new Date(a.expires_at) < now : false
    if (isExpired) return false

    // Admin and CEO bypass filtering and see all announcements
    const userRole = profile.role
    if (userRole === 'admin' || userRole === 'ceo') return true

    // Filter by target division
    if (a.target_division && a.target_division !== 'all') {
      const userDivision = profile.division || ''
      if (a.target_division.toLowerCase() !== userDivision.toLowerCase()) {
        return false
      }
    }

    // Filter by target role
    if (a.target_role && a.target_role !== 'all') {
      if (a.target_role === 'manager') {
        return ['area_manager', 'division_manager'].includes(userRole)
      }
      return a.target_role === userRole
    }

    return true
  })

  // Separate critical ones for the top banner, others for the popup
  const activeCritical = activeAnnouncements.filter((a) => a.priority === 'critical')
  const activeGeneral = activeAnnouncements.filter((a) => a.priority !== 'critical')

  return (
    <>
      <AnnouncementPopup announcements={activeGeneral} />
      <DashboardShell
        profile={profile}
        criticalAnnouncements={activeCritical}
        allowDivisionManagerReports={allowDivisionManagerReports}
        canSeeOpsMonitor={canAccessOpsMonitor(profile)}
      >
        {children}
      </DashboardShell>
    </>
  )
}
