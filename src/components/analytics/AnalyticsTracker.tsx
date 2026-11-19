'use client'

import { useEffect, useRef } from 'react'
import { usePathname } from 'next/navigation'
import { trackEvent, logApiMetric } from '@/lib/analytics'
import posthog from 'posthog-js'
import { Profile } from '@/types/database'

interface AnalyticsTrackerProps {
  employeeId?: string
  userRole?: string
  profile?: Profile
}

const FEATURE_NAME_MAP: Record<string, string> = {
  '/dashboard': 'Overview Dashboard',
  '/dashboard/planner': 'Daily Planner',
  '/dashboard/doctors': 'My Doctors',
  '/dashboard/visits': 'Visit Log',
  '/dashboard/sales-logs': 'Sales Logs',
  '/dashboard/followups': 'Follow-ups',
  '/dashboard/products': 'Products',
  '/dashboard/employees': 'Employee Directory',
  '/dashboard/reports': 'Executive Reports',
  '/dashboard/admin': 'Admin Panel',
  '/dashboard/admin/analytics': 'App Analytics'
}

export function AnalyticsTracker({ employeeId, userRole, profile }: AnalyticsTrackerProps) {
  const pathname = usePathname()
  const lastTrackedPath = useRef<string | null>(null)

  // Identify user in PostHog when profile/employeeId is present
  useEffect(() => {
    const id = profile?.id || employeeId
    if (!id || typeof window === 'undefined') return

    posthog.identify(id, {
      $name: profile?.name,
      name: profile?.name,
      $email: profile?.email,
      email: profile?.email,
      role: profile?.role || userRole,
      division: profile?.division,
      headquarters: profile?.headquarters || profile?.territory,
      territory: profile?.headquarters || profile?.territory,
      employee_id: profile?.employee_id,
    })
  }, [profile, employeeId, userRole])


  useEffect(() => {
    if (!pathname || lastTrackedPath.current === pathname) return
    lastTrackedPath.current = pathname

    const activeEmpId = profile?.id || employeeId || 'unknown'
    const activeRole = profile?.role || userRole || 'rep'
    const featureName = FEATURE_NAME_MAP[pathname] || `View: ${pathname}`

    // 1. Asynchronously log to internal SQLite / telemetry DB
    trackEvent(featureName, activeEmpId, activeRole, { path: pathname }, pathname)
    logApiMetric(pathname, 'GET', 200, 120, activeEmpId, activeRole)

    // 2. PostHog explicit feature capture
    if (typeof window !== 'undefined') {
      posthog.capture('page_viewed', {
        path: pathname,
        feature_name: featureName,
        user_role: activeRole,
      })
    }
  }, [pathname, employeeId, userRole, profile])

  return null
}

