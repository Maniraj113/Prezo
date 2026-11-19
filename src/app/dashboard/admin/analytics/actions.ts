// src/app/dashboard/admin/analytics/actions.ts
'use server'

import { DEFAULT_TENANT_ID } from '@/lib/config/tenant'
import { createClient } from '@/lib/supabase/server'
import { requireSession } from '@/lib/auth-server'
import { fetchBigQueryAnalytics, type BigQueryAnalyticsBundle } from '@/services/bigqueryAnalyticsService'

export interface AnalyticsSummary {
  dauToday: number
  mau30Days: number
  totalApiCallsToday: number
  failedApiCallsToday: number
  avgResponseTimeMs: number
  successRatePercent: number
  totalLogsIn30Days: number
}

export interface RoleFeatureUsage {
  role: string
  eventName: string
  count: number
}

export interface DailyTrendPoint {
  date: string
  activeUsers: number
  apiCalls: number
}

export interface FeatureUsage {
  eventName: string
  count: number
}

export interface ApiPerformanceItem {
  endpoint: string
  callCount: number
  avgTimeMs: number
  maxTimeMs: number
}

export interface ApiErrorItem {
  id: string
  endpoint: string | null
  statusCode: number | null
  errorMessage: string | null
  employeeId: string | null
  userRole: string | null
  createdAt: string
}

export interface InactiveEmployeeItem {
  id: string
  name: string
  role: string
  email: string
  division: string
  lastActive: string | null
}

export interface TimeframeBundle {
  summary: AnalyticsSummary
  roleFeatureUsage: RoleFeatureUsage[]
  topFeatures: FeatureUsage[]
  topApis: ApiPerformanceItem[]
  apiErrorsList: ApiErrorItem[]
  inactiveEmployees: InactiveEmployeeItem[]
  dailyTrend: DailyTrendPoint[]
}

export interface AnalyticsAllTimeframes {
  today: TimeframeBundle
  '7days': TimeframeBundle
  month: TimeframeBundle
  '30days': TimeframeBundle
}

import { fetchAllWithPagination } from '@/lib/db-utils'
import { istDayStart, todayISTStr } from '@/lib/dates'

async function fetchAllPaginated<T>(queryOrFactory: Parameters<typeof fetchAllWithPagination>[0]): Promise<T[]> {
  return fetchAllWithPagination<T>(queryOrFactory)
}

/** Active employee row used for the inactive-users list */
type AnalyticsEmployee = { id: string; name: string; role: string; email: string; division: string; status: string }

function buildBundleForTimeframe(
  timeframe: 'today' | '7days' | 'month' | '30days',
  employees: AnalyticsEmployee[],
  employeeLastActiveMap: Record<string, string>,
  thirtyDaysAgoISO: string,
  sevenDaysAgoISO: string,
  todayStartISO: string,
  firstOfCurrentMonthISO: string,
  bqBundle: BigQueryAnalyticsBundle
): TimeframeBundle {
  let timeframeStartISO = thirtyDaysAgoISO

  if (timeframe === 'today') {
    timeframeStartISO = todayStartISO
  } else if (timeframe === '7days') {
    timeframeStartISO = sevenDaysAgoISO
  } else if (timeframe === 'month') {
    timeframeStartISO = firstOfCurrentMonthISO
  } else {
    timeframeStartISO = thirtyDaysAgoISO
  }

  const inactiveEmployees: InactiveEmployeeItem[] = employees
    .filter((emp) => emp.role !== 'ceo' && emp.role !== 'admin')
    .map((emp) => ({
      id: emp.id,
      name: emp.name,
      role: emp.role,
      email: emp.email,
      division: emp.division,
      // Use the merged last-active date (latest of BigQuery events + Supabase visits)
      lastActive: employeeLastActiveMap[emp.id] || null
    }))
    .filter((emp: InactiveEmployeeItem) => !emp.lastActive || emp.lastActive < timeframeStartISO)
    .sort((a, b) => {
      if (!a.lastActive) return -1
      if (!b.lastActive) return 1
      return b.lastActive.localeCompare(a.lastActive)
    })

  return {
    summary: bqBundle.summary,
    roleFeatureUsage: bqBundle.roleFeatureUsage,
    topFeatures: bqBundle.topFeatures,
    topApis: bqBundle.topApis,
    apiErrorsList: bqBundle.apiErrorsList,
    inactiveEmployees,
    dailyTrend: bqBundle.dailyTrend
  }
}

export type AnalyticsTimeframe = 'today' | '7days' | 'month' | '30days'

/**
 * Loads the selected timeframe only (one BigQuery query, plus the 30-day bundle that
 * "last active" needs). Switching timeframe reloads from the server.
 */
export async function getAnalyticsDashboardData(timeframe: AnalyticsTimeframe = '30days'): Promise<AnalyticsAllTimeframes> {
  const session = await requireSession()
  
  if (!['admin', 'ceo'].includes(session.profile.role)) {
    throw new Error('Forbidden: Only Administrators can view application analytics.')
  }

  const supabase = await createClient()

  try {
    const now = new Date()
    const todayStr = todayISTStr(now)

    // IST calendar boundaries converted to UTC ISO strings (comparable with stored timestamps)
    const toUtcISO = (istTimestamp: string) => new Date(istTimestamp).toISOString()
    const todayStartISO = toUtcISO(istDayStart(todayStr))
    const sevenDaysAgoISO = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000).toISOString()
    const thirtyDaysAgoISO = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000).toISOString()
    const sixtyDaysAgoISO = new Date(now.getTime() - 60 * 24 * 60 * 60 * 1000).toISOString()
    const firstOfCurrentMonthISO = toUtcISO(istDayStart(`${todayStr.slice(0, 7)}-01`))

    const tenantId = session.profile.tenant_id || DEFAULT_TENANT_ID
    // Selected timeframe + the 30-day bundle ("last active"), last visit per person (SQL), employees
    const [bqSelected, bq30Raw, lastVisits, activeEmployees] = await Promise.all([
      fetchBigQueryAnalytics(timeframe),
      timeframe === '30days' ? Promise.resolve(null) : fetchBigQueryAnalytics('30days'),
      supabase.rpc('rpt_last_visit_by_employee', { p_tenant_id: tenantId, p_since: sixtyDaysAgoISO }),
      fetchAllPaginated<AnalyticsEmployee>(() =>
        supabase
          .from('employees')
          .select('id, name, role, email, division, status')
          .eq('tenant_id', tenantId)
          .eq('status', 'active')
      )
    ])
    const bq30Days = timeframe === '30days' ? bqSelected : bq30Raw
    if (lastVisits.error) throw new Error(`rpt_last_visit_by_employee: ${lastVisits.error.message} (run migration v25)`)

    const employees = activeEmployees

    // Last visit per person (computed in SQL)
    const employeeLastActiveMap: Record<string, string> = {}
    for (const r of (lastVisits.data || []) as { employee_id: string; last_visit: string }[]) {
      if (r.employee_id && r.last_visit) employeeLastActiveMap[r.employee_id] = r.last_visit
    }

    // Cross-verify with BigQuery event logs (the 30-day bundle has the most complete coverage)
    // Use bq30Days.lastActivePerUser to fill in activity for non-rep roles who don't have visits
    const bqLastActive = bq30Days?.lastActivePerUser || []
    bqLastActive.forEach((entry: { employeeId: string; lastActiveTs: string }) => {
      const { employeeId, lastActiveTs } = entry
      if (!employeeId || !lastActiveTs) return
      // BigQuery timestamps are in UTC ISO format — compare as ISO strings directly
      if (!employeeLastActiveMap[employeeId] || Date.parse(lastActiveTs) > Date.parse(employeeLastActiveMap[employeeId])) {
        employeeLastActiveMap[employeeId] = lastActiveTs
      }
    })

    // Provide empty bundle fallback for any null BigQuery result
    const emptyBqBundle = {
      summary: {
        dauToday: 0,
        mau30Days: 0,
        totalApiCallsToday: 0,
        failedApiCallsToday: 0,
        avgResponseTimeMs: 120,
        successRatePercent: 100,
        totalLogsIn30Days: 0
      },
      roleFeatureUsage: [],
      topFeatures: [],
      topApis: [],
      apiErrorsList: [],
      dailyTrend: [],
      lastActivePerUser: []
    }

    const bundle = buildBundleForTimeframe(timeframe, employees, employeeLastActiveMap, thirtyDaysAgoISO, sevenDaysAgoISO, todayStartISO, firstOfCurrentMonthISO, bqSelected || emptyBqBundle)
    // Only the selected timeframe is loaded; the screen asks the server again when it changes
    return { today: bundle, '7days': bundle, month: bundle, '30days': bundle }
  } catch (err) {
    console.error('[Analytics Dashboard Error]:', err)
    const emptyBundle: TimeframeBundle = {
      summary: {
        dauToday: 0,
        mau30Days: 0,
        totalApiCallsToday: 0,
        failedApiCallsToday: 0,
        avgResponseTimeMs: 0,
        successRatePercent: 100,
        totalLogsIn30Days: 0
      },
      roleFeatureUsage: [],
      topFeatures: [],
      topApis: [],
      apiErrorsList: [],
      inactiveEmployees: [],
      dailyTrend: []
    }
    return {
      today: emptyBundle,
      '7days': emptyBundle,
      month: emptyBundle,
      '30days': emptyBundle
    }
  }
}

