// src/services/opsMonitorService.ts
// Data for the Ops Monitor (/dashboard/admin/monitor). Server-side only.
//
// Sources (each one fails on its own; the page shows which source is down):
//   1. Database    ops_health_snapshot / ops_check_details (migration v35, service role)
//   2. PostHog     HogQL query API: errors, lost sessions, login errors, usage
//                  (needs POSTHOG_PERSONAL_API_KEY + POSTHOG_PROJECT_ID on the server)
//   3. BigQuery    server action telemetry and feature usage (existing App Analytics data)

import { createAdminClient } from '@/lib/supabase/server'
import { fetchBigQueryAnalytics, type BigQueryAnalyticsBundle } from '@/services/bigqueryAnalyticsService'

// ---------------------------------------------------------------------------
// Database
// ---------------------------------------------------------------------------
export type OpsSnapshot = {
  generated_at: string
  today: { visits: number; plans: number; sales_logs: number; secondary_sales: number; doctors_added: number; active_users: number; sign_ins: number }
  last: { visit: string | null; plan: string | null; sales_log: string | null; secondary: string | null; active_user: string | null; sign_in: string | null }
  totals: { active_doctors: number; active_employees: number; visits: number; plans: number; sales_logs: number; secondary_sales: number; logins: number; db_size: string }
  checks: Record<string, number>
}

export type OpsCheckRow = { name: string; detail: string }

export async function getOpsSnapshot(tenantId: string): Promise<OpsSnapshot> {
  const admin = createAdminClient()
  const { data, error } = await admin.rpc('ops_health_snapshot' as never, { p_tenant_id: tenantId } as never)
  if (error) throw new Error(`ops_health_snapshot: ${error.message} (run migration v35)`)
  return data as unknown as OpsSnapshot
}

export async function getOpsCheckDetails(tenantId: string, check: string): Promise<OpsCheckRow[]> {
  const admin = createAdminClient()
  const { data, error } = await admin.rpc('ops_check_details' as never, { p_tenant_id: tenantId, p_check: check, p_limit: 500 } as never)
  if (error) throw new Error(`ops_check_details: ${error.message}`)
  return (data as unknown as OpsCheckRow[]) || []
}

/** Active employees with no app activity recorded for `days` days (or never) */
export async function getInactiveEmployees(tenantId: string, days = 3): Promise<{ name: string; employee_id: string | null; role: string; division: string | null; last_active_at: string | null }[]> {
  const admin = createAdminClient()
  const since = new Date(Date.now() - days * 86400000).toISOString()
  const { data, error } = await admin
    .from('employees')
    .select('name, employee_id, role, division, last_active_at')
    .eq('tenant_id', tenantId)
    .eq('status', 'active')
    .or(`last_active_at.is.null,last_active_at.lt.${since}`)
    .order('last_active_at', { ascending: true, nullsFirst: true })
    .limit(500)
  if (error) throw new Error(`employees: ${error.message}`)
  return (data || []) as { name: string; employee_id: string | null; role: string; division: string | null; last_active_at: string | null }[]
}

// ---------------------------------------------------------------------------
// PostHog (HogQL query API)
// ---------------------------------------------------------------------------
function postHogApiHost(): string {
  if (process.env.POSTHOG_API_HOST) return process.env.POSTHOG_API_HOST.replace(/\/$/, '')
  // Ingestion host (us.i.posthog.com) -> app/API host (us.posthog.com)
  const ingest = process.env.NEXT_PUBLIC_POSTHOG_HOST || 'https://us.i.posthog.com'
  return ingest.replace('.i.posthog.com', '.posthog.com').replace(/\/$/, '')
}

export function postHogConfigured(): boolean {
  return Boolean(process.env.POSTHOG_PERSONAL_API_KEY && process.env.POSTHOG_PROJECT_ID)
}

type HogRow = (string | number | null)[]

async function hogql(query: string): Promise<HogRow[]> {
  const res = await fetch(`${postHogApiHost()}/api/projects/${process.env.POSTHOG_PROJECT_ID}/query/`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${process.env.POSTHOG_PERSONAL_API_KEY}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ query: { kind: 'HogQLQuery', query } }),
    cache: 'no-store',
    signal: AbortSignal.timeout(20000),
  })
  if (!res.ok) {
    const body = await res.text().catch(() => '')
    throw new Error(`PostHog ${res.status}: ${body.slice(0, 200)}`)
  }
  const json = (await res.json()) as { results?: HogRow[] }
  return json.results || []
}

// Only this app's events (super property registered in PostHogProvider)
const APP = `properties.app = 'meu_amor'`
const TODAY = `toDate(toTimeZone(timestamp, 'Asia/Kolkata')) = toDate(toTimeZone(now(), 'Asia/Kolkata'))`
const EXC_MESSAGE = `coalesce(nullIf(toString(properties.$exception_message), ''), nullIf(JSONExtractString(toString(properties.$exception_list), 1, 'value'), ''), 'Unknown error')`
const EXC_TYPE = `coalesce(nullIf(JSONExtractString(toString(properties.$exception_list), 1, 'type'), ''), nullIf(toString(properties.$exception_type), ''), 'Error')`

export type PostHogSummary = {
  dau: number; wau: number; mau: number
  errorsToday: number; errors7d: number
  sessionLostToday: number; sessionLost7d: number
  loginErrorsToday: number; loginErrors7d: number
  signOutsToday: number; pageviewsToday: number
}
export type ErrorGroup = { message: string; type: string; count: number; users: number; lastSeen: string; path: string | null }
export type IssueEvent = {
  at: string; event: string; who: string | null; employeeId: string | null; role: string | null
  path: string | null; from: string | null; stage: string | null; reason: string | null; message: string | null
  input: string | null; browser: string | null; os: string | null; device: string | null
}
export type ScreenUsage = { path: string; views: number; users: number }
export type DayTrend = { day: string; users: number; errors: number; sessionLost: number; loginErrors: number }
export type PersonActivity = { name: string; role: string | null; views: number; lastSeen: string }

export type PostHogOps = {
  configured: boolean
  error: string | null
  summary: PostHogSummary | null
  errorGroups: ErrorGroup[]
  issues: IssueEvent[]
  screens: ScreenUsage[]
  trend: DayTrend[]
  people: PersonActivity[]
}

const num = (v: unknown) => Number(v) || 0
const str = (v: unknown) => (v === null || v === undefined || v === '' ? null : String(v))

export async function getPostHogOps(): Promise<PostHogOps> {
  const empty: PostHogOps = { configured: postHogConfigured(), error: null, summary: null, errorGroups: [], issues: [], screens: [], trend: [], people: [] }
  if (!empty.configured) return empty

  const [summary, groups, issues, screens, trend, people] = await Promise.allSettled([
    hogql(`
      SELECT
        uniqIf(person_id, event = '$pageview' AND ${TODAY}),
        uniqIf(person_id, event = '$pageview' AND timestamp > now() - INTERVAL 7 DAY),
        uniqIf(person_id, event = '$pageview'),
        countIf(event = '$exception' AND ${TODAY}),
        countIf(event = '$exception' AND timestamp > now() - INTERVAL 7 DAY),
        countIf(event = 'session_lost' AND ${TODAY}),
        countIf(event = 'session_lost' AND timestamp > now() - INTERVAL 7 DAY),
        countIf(event = 'login_error' AND ${TODAY}),
        countIf(event = 'login_error' AND timestamp > now() - INTERVAL 7 DAY),
        countIf(event = 'signed_out' AND ${TODAY}),
        countIf(event = '$pageview' AND ${TODAY})
      FROM events
      WHERE timestamp > now() - INTERVAL 30 DAY AND ${APP}`),
    hogql(`
      SELECT ${EXC_MESSAGE} AS message, ${EXC_TYPE} AS type, count() AS n, uniq(person_id) AS users,
             max(timestamp) AS last_seen, argMax(toString(properties.$pathname), timestamp) AS path
      FROM events
      WHERE event = '$exception' AND timestamp > now() - INTERVAL 7 DAY AND ${APP}
      GROUP BY message, type ORDER BY n DESC LIMIT 100`),
    hogql(`
      SELECT timestamp, event, person.properties.name, person.properties.employee_id, person.properties.role,
             properties.$pathname, properties.from, properties.stage, properties.reason,
             if(event = '$exception', ${EXC_MESSAGE}, coalesce(toString(properties.message), toString(properties.code))),
             properties.input, properties.$browser, properties.$os, properties.$device_type
      FROM events
      WHERE event IN ('$exception', 'session_lost', 'login_error', 'signed_out')
        AND timestamp > now() - INTERVAL 7 DAY AND ${APP}
      ORDER BY timestamp DESC LIMIT 300`),
    hogql(`
      SELECT replaceRegexpAll(toString(properties.$pathname), '[0-9a-fA-F]{8}-[0-9a-fA-F-]{27,}', ':id') AS path,
             count() AS views, uniq(person_id) AS users
      FROM events
      WHERE event = '$pageview' AND timestamp > now() - INTERVAL 7 DAY AND ${APP}
      GROUP BY path ORDER BY views DESC LIMIT 30`),
    hogql(`
      SELECT toDate(toTimeZone(timestamp, 'Asia/Kolkata')) AS day,
             uniqIf(person_id, event = '$pageview'), countIf(event = '$exception'),
             countIf(event = 'session_lost'), countIf(event = 'login_error')
      FROM events
      WHERE timestamp > now() - INTERVAL 14 DAY AND ${APP}
      GROUP BY day ORDER BY day DESC`),
    hogql(`
      SELECT coalesce(toString(person.properties.name), toString(person.properties.email), 'Unknown') AS who,
             any(person.properties.role) AS role, count() AS views, max(timestamp) AS last_seen
      FROM events
      WHERE event = '$pageview' AND timestamp > now() - INTERVAL 7 DAY AND ${APP}
      GROUP BY who ORDER BY last_seen DESC LIMIT 300`),
  ])

  const errors: string[] = []
  const take = <T,>(r: PromiseSettledResult<HogRow[]>, label: string, map: (rows: HogRow[]) => T, fallback: T): T => {
    if (r.status === 'fulfilled') return map(r.value)
    errors.push(`${label}: ${r.reason instanceof Error ? r.reason.message : String(r.reason)}`)
    return fallback
  }

  return {
    configured: true,
    summary: take(summary, 'summary', rows => {
      const r = rows[0] || []
      return {
        dau: num(r[0]), wau: num(r[1]), mau: num(r[2]),
        errorsToday: num(r[3]), errors7d: num(r[4]),
        sessionLostToday: num(r[5]), sessionLost7d: num(r[6]),
        loginErrorsToday: num(r[7]), loginErrors7d: num(r[8]),
        signOutsToday: num(r[9]), pageviewsToday: num(r[10]),
      }
    }, null),
    errorGroups: take(groups, 'errors', rows => rows.map(r => ({
      message: String(r[0] ?? 'Unknown error'), type: String(r[1] ?? 'Error'), count: num(r[2]), users: num(r[3]),
      lastSeen: String(r[4] ?? ''), path: str(r[5]),
    })), []),
    issues: take(issues, 'issues', rows => rows.map(r => ({
      at: String(r[0] ?? ''), event: String(r[1] ?? ''), who: str(r[2]), employeeId: str(r[3]), role: str(r[4]),
      path: str(r[5]), from: str(r[6]), stage: str(r[7]), reason: str(r[8]), message: str(r[9]),
      input: str(r[10]), browser: str(r[11]), os: str(r[12]), device: str(r[13]),
    })), []),
    screens: take(screens, 'screens', rows => rows.map(r => ({ path: String(r[0] ?? ''), views: num(r[1]), users: num(r[2]) })), []),
    trend: take(trend, 'trend', rows => rows.map(r => ({
      day: String(r[0] ?? ''), users: num(r[1]), errors: num(r[2]), sessionLost: num(r[3]), loginErrors: num(r[4]),
    })), []),
    people: take(people, 'people', rows => rows.map(r => ({
      name: String(r[0] ?? 'Unknown'), role: str(r[1]), views: num(r[2]), lastSeen: String(r[3] ?? ''),
    })), []),
    error: errors.length ? errors.join(' | ') : null,
  }
}

// ---------------------------------------------------------------------------
// BigQuery (server actions telemetry + feature usage)
// ---------------------------------------------------------------------------
export async function getServerTelemetry(): Promise<{ data: BigQueryAnalyticsBundle | null; error: string | null }> {
  try {
    const data = await fetchBigQueryAnalytics('7days')
    return { data, error: data ? null : 'BigQuery returned no data (check GCP credentials / dataset)' }
  } catch (e) {
    return { data: null, error: e instanceof Error ? e.message : String(e) }
  }
}
