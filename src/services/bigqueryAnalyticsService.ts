// src/services/bigqueryAnalyticsService.ts
import { BigQuery } from '@google-cloud/bigquery'

const projectId = process.env.BIGQUERY_PROJECT_ID || process.env.GCP_PROJECT_ID || process.env.GOOGLE_CLOUD_PROJECT || 'meu-amor-prod-2026'
const datasetId = process.env.BIGQUERY_ANALYTICS_DATASET || 'meu_amor_analytics'

let bqClient: BigQuery | null = null
function getBigQueryClient(): BigQuery {
  if (!bqClient) {
    bqClient = new BigQuery({ projectId })
  }
  return bqClient
}

export interface BigQueryAnalyticsBundle {
  summary: {
    dauToday: number
    mau30Days: number
    totalApiCallsToday: number
    failedApiCallsToday: number
    avgResponseTimeMs: number
    successRatePercent: number
    totalLogsIn30Days: number
  }
  roleFeatureUsage: { role: string; eventName: string; count: number }[]
  topFeatures: { eventName: string; count: number }[]
  topApis: { endpoint: string; callCount: number; avgTimeMs: number; maxTimeMs: number }[]
  apiErrorsList: {
    id: string
    endpoint: string | null
    statusCode: number | null
    errorMessage: string | null
    employeeId: string | null
    userRole: string | null
    createdAt: string
  }[]
  dailyTrend: { date: string; activeUsers: number; apiCalls: number }[]
  // Last-active timestamp per employee_id, used to compute inactive users
  lastActivePerUser: { employeeId: string; lastActiveTs: string }[]
}

export async function fetchBigQueryAnalytics(timeframe: 'today' | '7days' | 'month' | '30days'): Promise<BigQueryAnalyticsBundle | null> {
  try {
    const bq = getBigQueryClient()

    let intervalDays = 30
    if (timeframe === 'today') intervalDays = 1
    else if (timeframe === '7days') intervalDays = 7
    else if (timeframe === 'month') intervalDays = 30
    else intervalDays = 30

    // For "today" timeframe: use the calendar day boundary in IST
    // For other timeframes: use rolling window of intervalDays
    const windowFilter = timeframe === 'today'
      ? `DATE(timestamp, 'Asia/Kolkata') = CURRENT_DATE('Asia/Kolkata')`
      : `timestamp >= TIMESTAMP_SUB(CURRENT_TIMESTAMP(), INTERVAL ${intervalDays} DAY)`

    const windowFilterTelemetry = timeframe === 'today'
      ? `DATE(timestamp, 'Asia/Kolkata') = CURRENT_DATE('Asia/Kolkata')`
      : `timestamp >= TIMESTAMP_SUB(CURRENT_TIMESTAMP(), INTERVAL ${intervalDays} DAY)`

    // Query 1: Aggregated User Events by Feature & Role — scoped to timeframe window
    const eventsQuery = `
      SELECT 
        IFNULL(user_role, 'rep') as role,
        IFNULL(event_name, screen_name) as eventName,
        COUNT(*) as count
      FROM \`${projectId}.${datasetId}.user_events\`
      WHERE ${windowFilter}
      GROUP BY role, eventName
      ORDER BY count DESC
      LIMIT 100
    `

    // Query 2: API Telemetry Summary — scoped to timeframe window
    const telemetryQuery = `
      SELECT 
        COUNT(*) as totalCalls,
        COUNTIF(status_code >= 400 OR error_message IS NOT NULL) as failedCalls,
        IFNULL(ROUND(AVG(response_time_ms)), 120) as avgResponseTime
      FROM \`${projectId}.${datasetId}.api_telemetry\`
      WHERE ${windowFilterTelemetry}
    `

    // Query 3: Top Endpoint Performance — scoped to timeframe window
    const topApisQuery = `
      SELECT 
        endpoint,
        COUNT(*) as callCount,
        IFNULL(ROUND(AVG(response_time_ms)), 120) as avgTimeMs,
        IFNULL(MAX(response_time_ms), 120) as maxTimeMs
      FROM \`${projectId}.${datasetId}.api_telemetry\`
      WHERE ${windowFilterTelemetry}
      GROUP BY endpoint
      ORDER BY callCount DESC
      LIMIT 15
    `

    // Query 4: API Errors List — scoped to timeframe window
    const apiErrorsQuery = `
      SELECT 
        telemetry_id as id,
        endpoint,
        status_code as statusCode,
        error_message as errorMessage,
        employee_id as employeeId,
        user_role as userRole,
        CAST(timestamp AS STRING) as createdAt
      FROM \`${projectId}.${datasetId}.api_telemetry\`
      WHERE (status_code >= 400 OR error_message IS NOT NULL)
        AND ${windowFilterTelemetry}
      ORDER BY timestamp DESC
      LIMIT 50
    `

    // Query 5: Active Users Trend — daily OR hourly depending on timeframe
    const dailyTrendQuery = timeframe === 'today'
      ? `
        SELECT 
          FORMAT_TIMESTAMP('%H:00', timestamp, 'Asia/Kolkata') as date,
          COUNT(DISTINCT employee_id) as activeUsers,
          COUNT(*) as apiCalls
        FROM \`${projectId}.${datasetId}.user_events\`
        WHERE DATE(timestamp, 'Asia/Kolkata') = CURRENT_DATE('Asia/Kolkata')
        GROUP BY date
        ORDER BY date ASC
      `
      : `
        SELECT 
          FORMAT_TIMESTAMP('%Y-%m-%d', timestamp, 'Asia/Kolkata') as date,
          COUNT(DISTINCT employee_id) as activeUsers,
          COUNT(*) as apiCalls
        FROM \`${projectId}.${datasetId}.user_events\`
        WHERE timestamp >= TIMESTAMP_SUB(CURRENT_TIMESTAMP(), INTERVAL ${intervalDays} DAY)
        GROUP BY date
        ORDER BY date ASC
      `

    // Query 6: Active Users count for the selected window (NOT hardcoded 30 days)
    // dauToday = users active in the SELECTED timeframe window
    // mau30Days = always the 30-day MAU for the KPI card
    const userMetricsQuery = `
      SELECT 
        COUNT(DISTINCT IF(${windowFilter}, employee_id, NULL)) as activeUsersInWindow,
        COUNT(DISTINCT IF(timestamp >= TIMESTAMP_SUB(CURRENT_TIMESTAMP(), INTERVAL 30 DAY), employee_id, NULL)) as mau30Days,
        COUNT(IF(${windowFilter}, 1, NULL)) as totalLogsInWindow
      FROM \`${projectId}.${datasetId}.user_events\`
      WHERE timestamp >= TIMESTAMP_SUB(CURRENT_TIMESTAMP(), INTERVAL 30 DAY)
    `

    // Query 7: Last active timestamp per employee from BigQuery events
    // Used to cross-verify with Supabase visit logs for accurate inactive user computation
    const lastActivePerUserQuery = `
      SELECT
        employee_id as employeeId,
        CAST(MAX(timestamp) AS STRING) as lastActiveTs
      FROM \`${projectId}.${datasetId}.user_events\`
      WHERE timestamp >= TIMESTAMP_SUB(CURRENT_TIMESTAMP(), INTERVAL 60 DAY)
        AND employee_id IS NOT NULL
      GROUP BY employee_id
    `

    const [
      [eventsRows],
      [telemetryRows],
      [topApisRows],
      [apiErrorsRows],
      [dailyTrendRows],
      [userMetricsRows],
      [lastActiveRows]
    ] = await Promise.all([
      bq.query({ query: eventsQuery }),
      bq.query({ query: telemetryQuery }),
      bq.query({ query: topApisQuery }),
      bq.query({ query: apiErrorsQuery }),
      bq.query({ query: dailyTrendQuery }),
      bq.query({ query: userMetricsQuery }),
      bq.query({ query: lastActivePerUserQuery })
    ])

    const telem = telemetryRows[0] || {}
    const userMet = userMetricsRows[0] || {}

    const totalCalls = Number(telem.totalCalls) || 0
    const failedCalls = Number(telem.failedCalls) || 0
    const successRatePercent = totalCalls > 0 ? Math.round(((totalCalls - failedCalls) / totalCalls) * 100) : 100

    const summary = {
      // dauToday = active users in the SELECTED timeframe window (not always "today")
      dauToday: Number(userMet.activeUsersInWindow) || 0,
      mau30Days: Number(userMet.mau30Days) || 0,
      totalApiCallsToday: totalCalls,
      failedApiCallsToday: failedCalls,
      avgResponseTimeMs: Number(telem.avgResponseTime) || 120,
      successRatePercent,
      totalLogsIn30Days: Number(userMet.totalLogsInWindow) || 0
    }

    const featureMap: Record<string, number> = {}
    const roleFeatureUsage: { role: string; eventName: string; count: number }[] = []

    eventsRows.forEach((r) => {
      const role = r.role || 'rep'
      const eventName = r.eventName || 'System Action'
      const count = Number(r.count) || 0

      featureMap[eventName] = (featureMap[eventName] || 0) + count
      roleFeatureUsage.push({ role, eventName, count })
    })

    const topFeatures = Object.entries(featureMap)
      .map(([eventName, count]) => ({ eventName, count }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 10)

    const topApis = topApisRows.map((r) => ({
      endpoint: r.endpoint,
      callCount: Number(r.callCount),
      avgTimeMs: Number(r.avgTimeMs),
      maxTimeMs: Number(r.maxTimeMs)
    }))

    const apiErrorsList = apiErrorsRows.map((r) => ({
      id: r.id,
      endpoint: r.endpoint || null,
      statusCode: r.statusCode ? Number(r.statusCode) : 500,
      errorMessage: r.errorMessage || 'Unhandled Exception',
      employeeId: r.employeeId || null,
      userRole: r.userRole || null,
      createdAt: r.createdAt
    }))

    const dailyTrend = dailyTrendRows.map((r) => ({
      date: r.date,
      activeUsers: Number(r.activeUsers),
      apiCalls: Number(r.apiCalls)
    }))

    const lastActivePerUser = lastActiveRows.map((r) => ({
      employeeId: r.employeeId,
      lastActiveTs: r.lastActiveTs
    }))

    return {
      summary,
      roleFeatureUsage,
      topFeatures,
      topApis,
      apiErrorsList,
      dailyTrend,
      lastActivePerUser
    }
  } catch (error) {
    console.warn('[BigQuery Analytics Query Warn]:', error)
    return null
  }
}
