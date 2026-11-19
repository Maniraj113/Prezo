import posthog from 'posthog-js'
import { MeuAmorEventName } from '@/types/database'

export async function trackEvent(
  eventName: MeuAmorEventName | string,
  employeeId?: string | null,
  userRole?: string | null,
  metadata?: Record<string, unknown>,
  screenName?: string
): Promise<void> {
  // 1. PostHog Client-Side Capture
  try {
    if (typeof window !== 'undefined') {
      posthog.capture(String(eventName), {
        employee_id: employeeId || null,
        user_role: userRole || null,
        screen_name: screenName || null,
        ...metadata,
      })
    }
  } catch {
    // Non-blocking
  }

  // 2. Non-blocking asynchronous execution via API route -> BigQuery / SQLite telemetry
  try {
    const payload = {
      eventId: `evt_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`,
      timestamp: new Date().toISOString(),
      employeeId: employeeId || null,
      userRole: userRole || null,
      eventName,
      screenName: screenName || null,
      metadata: metadata || {}
    }

    if (typeof window !== 'undefined' && 'navigator' in window && 'sendBeacon' in navigator) {
      const blob = new Blob([JSON.stringify({ type: 'event', payload })], { type: 'application/json' })
      navigator.sendBeacon('/api/analytics/track', blob)
    } else {
      fetch('/api/analytics/track', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ type: 'event', payload }),
        keepalive: true
      }).catch(() => {})
    }
  } catch (error) {
    // Fail silently so user flows are never disrupted by logging failures
    console.warn('[Analytics non-blocking warn]:', error)
  }
}


export async function logApiMetric(
  endpoint: string,
  httpMethod: string,
  statusCode: number,
  responseTimeMs: number,
  employeeId?: string | null,
  userRole?: string | null,
  errorMessage?: string | null
): Promise<void> {
  try {
    const payload = {
      telemetryId: `tel_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`,
      timestamp: new Date().toISOString(),
      endpoint,
      httpMethod,
      statusCode,
      responseTimeMs,
      employeeId: employeeId || null,
      userRole: userRole || null,
      errorMessage: errorMessage || null
    }

    if (typeof window !== 'undefined' && 'navigator' in window && 'sendBeacon' in navigator) {
      const blob = new Blob([JSON.stringify({ type: 'telemetry', payload })], { type: 'application/json' })
      navigator.sendBeacon('/api/analytics/track', blob)
    } else {
      fetch('/api/analytics/track', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ type: 'telemetry', payload }),
        keepalive: true
      }).catch(() => {})
    }
  } catch (error) {
    console.warn('[API Log non-blocking warn]:', error)
  }
}

