// src/app/dashboard/reports/page.tsx
import { requireSession } from '@/lib/auth-server'
import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import { ExecutiveReportsClient } from '@/components/reports/ExecutiveReportsClient'
import { loadReportsScreen, parseReportsParams } from '@/services/reportsScreen'
import { DEFAULT_TENANT_ID } from '@/lib/config/tenant'
import { todayISTStr } from '@/lib/dates'

export const dynamic = 'force-dynamic'

export default async function ExecutiveReportsPage(props: {
  searchParams: Promise<Record<string, string | undefined>>
}) {
  const searchParams = await props.searchParams
  const params = parseReportsParams(searchParams)
  const { profile } = await requireSession()

  const supabase = await createClient()

  // Strict Security Guard: CEO has permanent access.
  // Division Managers are granted access based on dynamic system configuration in the Admin Panel.
  let isAuthorized = profile.role === 'ceo'
  if (!isAuthorized && profile.role === 'division_manager') {
    let configQuery = supabase
      .from('announcements')
      .select('is_active')
      .eq('category', 'system_config')
      .eq('title', 'CONFIG_DIVISION_MANAGER_REPORTS')

    if (profile.tenant_id) {
      configQuery = configQuery.eq('tenant_id', profile.tenant_id)
    }

    const { data: configRow } = await configQuery.maybeSingle()

    if (configRow && (configRow.is_active === 1 || configRow.is_active === true)) {
      isAuthorized = true
    }
  }

  if (!isAuthorized) {
    redirect('/dashboard')
  }

  // Division managers only see their own division
  if (profile.role === 'division_manager' && profile.division) params.division = profile.division

  // Missing tab: one SQL call returns the rows and counts. Work details loads itself, month by month.
  const data = await loadReportsScreen(supabase, profile.tenant_id || DEFAULT_TENANT_ID, params)

  return <ExecutiveReportsClient data={data} userRole={profile.role} todayIST={todayISTStr()} lockedDivision={profile.role === 'division_manager' ? profile.division : null} />
}
