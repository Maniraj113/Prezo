// src/app/dashboard/admin/analytics/page.tsx
import { requireSession } from '@/lib/auth-server'
import { redirect } from 'next/navigation'
import { canAccessOpsMonitor } from '@/lib/opsMonitor'
import { getAnalyticsDashboardData } from './actions'
import { AnalyticsDashboardClient } from '@/components/admin/AnalyticsDashboardClient'

export const dynamic = 'force-dynamic'

export default async function SystemAnalyticsPage(props: {
  searchParams?: Promise<{ timeframe?: string }>
}) {
  const searchParams = props?.searchParams ? await props.searchParams : {}
  const initialTimeframe = (['today', '7days', 'month', '30days'].includes(searchParams?.timeframe || '') ? searchParams!.timeframe : '30days') as 'today' | '7days' | 'month' | '30days'
  const { profile } = await requireSession()

  // Guard: Administrators, CEOs, and authorized Ops personnel can access telemetry
  if (!['admin', 'ceo'].includes(profile.role) && !canAccessOpsMonitor(profile)) {
    redirect('/dashboard')
  }

  const allData = await getAnalyticsDashboardData(initialTimeframe)

  return (
    <AnalyticsDashboardClient
      initialTimeframe={initialTimeframe}
      allTimeframesData={allData}
    />
  )
}
