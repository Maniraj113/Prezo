// src/lib/analytics-server.ts
import { BigQuery } from '@google-cloud/bigquery'
import { MeuAmorEventName } from '@/types/database'

const projectId = process.env.GCP_PROJECT_ID || process.env.GOOGLE_CLOUD_PROJECT || 'meu-amor-prod-2026'
const datasetId = process.env.BIGQUERY_ANALYTICS_DATASET || 'meu_amor_analytics'

let bqInstance: BigQuery | null = null
function getBigQueryClient(): BigQuery {
  if (!bqInstance) {
    bqInstance = new BigQuery({ projectId })
  }
  return bqInstance
}

export async function trackEventServer(
  eventName: MeuAmorEventName | string,
  employeeId?: string | null,
  userRole?: string | null,
  metadata?: Record<string, unknown>,
  screenName?: string
): Promise<void> {
  try {
    const bq = getBigQueryClient()
    const row = {
      event_id: `evt_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`,
      timestamp: new Date().toISOString(),
      employee_id: employeeId || null,
      user_role: userRole || null,
      event_name: eventName,
      screen_name: screenName || null,
      metadata: metadata ? JSON.stringify(metadata) : JSON.stringify({})
    }

    bq.dataset(datasetId).table('user_events').insert([row]).catch(() => {})
  } catch {
    // Non-blocking silent catch to keep dev server clean and fast
  }
}

export async function logApiMetricServer(
  endpoint: string,
  httpMethod: string,
  statusCode: number,
  responseTimeMs: number,
  employeeId?: string | null,
  userRole?: string | null,
  errorMessage?: string | null
): Promise<void> {
  try {
    const bq = getBigQueryClient()
    const row = {
      telemetry_id: `tel_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`,
      timestamp: new Date().toISOString(),
      endpoint,
      http_method: httpMethod,
      status_code: statusCode,
      response_time_ms: responseTimeMs,
      employee_id: employeeId || null,
      user_role: userRole || null,
      error_message: errorMessage || null
    }

    bq.dataset(datasetId).table('api_telemetry').insert([row]).catch(() => {})
  } catch {
    // Non-blocking silent catch
  }
}

