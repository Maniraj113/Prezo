// /dashboard/admin/monitor — Ops Monitor: one place to check app health every day.
// Access: OPS_MONITOR_ACCESS allow-list only (default CEO002 / owner email), checked here on the server.
import { redirect } from 'next/navigation'
import { requireSession } from '@/lib/auth-server'
import { canAccessOpsMonitor } from '@/lib/opsMonitor'
import { DEFAULT_TENANT_ID } from '@/lib/config/tenant'
import { getInactiveEmployees, getOpsSnapshot, getPostHogOps, getServerTelemetry } from '@/services/opsMonitorService'
import { OpsMonitorClient } from '@/components/admin/OpsMonitorClient'

export const dynamic = 'force-dynamic'

const errText = (r: PromiseSettledResult<unknown>) => (r.status === 'rejected' ? (r.reason instanceof Error ? r.reason.message : String(r.reason)) : null)

export default async function OpsMonitorPage() {
  const { profile } = await requireSession()
  if (!canAccessOpsMonitor(profile)) redirect('/dashboard')

  const tenantId = profile.tenant_id || DEFAULT_TENANT_ID

  // All sources in parallel; each one can fail without hiding the others
  const [snapshot, posthog, telemetry, inactive] = await Promise.allSettled([
    getOpsSnapshot(tenantId),
    getPostHogOps(),
    getServerTelemetry(),
    getInactiveEmployees(tenantId, 3),
  ])

  return (
    <OpsMonitorClient
      loadedAt={new Date().toISOString()}
      snapshot={snapshot.status === 'fulfilled' ? snapshot.value : null}
      snapshotError={errText(snapshot)}
      posthog={posthog.status === 'fulfilled' ? posthog.value : null}
      posthogError={errText(posthog) ?? (posthog.status === 'fulfilled' ? posthog.value.error : null)}
      telemetry={telemetry.status === 'fulfilled' ? telemetry.value.data : null}
      telemetryError={errText(telemetry) ?? (telemetry.status === 'fulfilled' ? telemetry.value.error : null)}
      inactive={inactive.status === 'fulfilled' ? inactive.value : []}
      inactiveError={errText(inactive)}
    />
  )
}
