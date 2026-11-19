// src/lib/telemetry.ts
// Client-side operational events for the Ops Monitor (PostHog). Never throws:
// monitoring must not break a user flow.
'use client'

import posthog from 'posthog-js'

/** Event names the Ops Monitor reads (keep in sync with src/services/opsMonitorService.ts) */
export const OPS_EVENTS = {
  sessionLost: 'session_lost',   // landed on /login after being bounced from the app (not a sign-out)
  loginError: 'login_error',     // employee lookup, OTP send or OTP verify failed
  signedOut: 'signed_out',       // user pressed Sign out
} as const

export function captureOpsEvent(name: string, props: Record<string, unknown> = {}): void {
  try {
    if (typeof window === 'undefined' || !posthog.__loaded) return
    posthog.capture(name, { ...props, app: 'meu_amor' })
  } catch {
    // never block the user
  }
}

/** Report a caught error (error pages, failed actions) to PostHog error tracking */
export function captureOpsException(error: unknown, props: Record<string, unknown> = {}): void {
  try {
    if (typeof window === 'undefined' || !posthog.__loaded) return
    posthog.captureException(error instanceof Error ? error : new Error(String(error)), { ...props, app: 'meu_amor' })
  } catch {
    // never block the user
  }
}
