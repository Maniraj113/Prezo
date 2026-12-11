// /dashboard/admin/leads — Protected tracker for standalone website traffic, UTM attribution, and pilot leads.
import { redirect } from 'next/navigation'
import { requireSession } from '@/lib/auth-server'
import { canAccessOpsMonitor } from '@/lib/opsMonitor'
import { getSiteTrackingData } from '@/services/siteTrackingService'
import { WebsiteLeadsClient } from '@/components/admin/WebsiteLeadsClient'

export const dynamic = 'force-dynamic'

export default async function WebsiteLeadsPage({
  searchParams,
}: {
  searchParams?: Promise<{ days?: string }>
}) {
  const { profile } = await requireSession()
  if (!['admin', 'ceo'].includes(profile.role) && !canAccessOpsMonitor(profile)) {
    redirect('/dashboard')
  }

  const sp = searchParams ? await searchParams : {}
  const days = Number(sp?.days || 30)
  const data = await getSiteTrackingData(Number.isFinite(days) ? days : 30)

  return <WebsiteLeadsClient initialData={data} />
}
