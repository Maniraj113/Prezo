// src/app/api/analytics/track/route.ts
import { NextResponse } from 'next/server'
import { BigQuery } from '@google-cloud/bigquery'

const projectId = process.env.BIGQUERY_PROJECT_ID || process.env.GCP_PROJECT_ID || process.env.GOOGLE_CLOUD_PROJECT || 'meu-amor-prod-2026'
const datasetId = process.env.BIGQUERY_ANALYTICS_DATASET || 'meu_amor_analytics'

// Lazy-loaded singleton instance of BigQuery client
let bqInstance: BigQuery | null = null
function getBigQueryClient(): BigQuery {
  if (!bqInstance) {
    bqInstance = new BigQuery({ projectId })
  }
  return bqInstance
}

export async function POST(request: Request) {
  // Cap payload size to 32KB
  const contentLength = request.headers.get('content-length')
  if (contentLength && parseInt(contentLength, 10) > 32768) {
    return NextResponse.json({ error: 'Payload too large (max 32KB)' }, { status: 413 })
  }

  try {
    const body = await request.json()
    const { type, payload } = body || {}

    if (type && payload) {
      const bq = getBigQueryClient()
      const dataset = bq.dataset(datasetId)
      const employeeId = payload.employeeId || null
      const userRole = payload.userRole || null

      if (type === 'event') {
        const row = {
          event_id: payload.eventId || `evt_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`,
          timestamp: payload.timestamp || new Date().toISOString(),
          employee_id: employeeId,
          user_role: userRole,
          event_name: typeof payload.eventName === 'string' ? payload.eventName.slice(0, 100) : 'App Event',
          screen_name: typeof payload.screenName === 'string' ? payload.screenName.slice(0, 100) : null,
          session_id: payload.sessionId || null,
          device_info: payload.deviceInfo ? JSON.stringify(payload.deviceInfo).slice(0, 2048) : null,
          metadata: payload.metadata ? JSON.stringify(payload.metadata).slice(0, 4096) : JSON.stringify({})
        }

        // Non-blocking streaming insert into BigQuery
        dataset.table('user_events').insert([row]).catch((err) => {
          console.warn('[BigQuery Streaming Warn]: user_events insert failed', err?.message || err)
        })
      } else if (type === 'telemetry') {
        const row = {
          telemetry_id: payload.telemetryId || `tel_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`,
          timestamp: payload.timestamp || new Date().toISOString(),
          endpoint: typeof payload.endpoint === 'string' ? payload.endpoint.slice(0, 200) : 'API Request',
          http_method: payload.httpMethod || 'GET',
          status_code: Number(payload.statusCode) || 200,
          response_time_ms: Number(payload.responseTimeMs) || 0,
          employee_id: employeeId,
          user_role: userRole,
          error_message: typeof payload.errorMessage === 'string' ? payload.errorMessage.slice(0, 500) : null
        }

        dataset.table('api_telemetry').insert([row]).catch((err) => {
          console.warn('[BigQuery Streaming Warn]: api_telemetry insert failed', err?.message || err)
        })
      }
    }

    return NextResponse.json({ success: true })
  } catch {
    return NextResponse.json({ success: true })
  }
}
