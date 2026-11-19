'use server'

import { requireSession } from '@/lib/auth-server'
import { canAccessOpsMonitor } from '@/lib/opsMonitor'
import { DEFAULT_TENANT_ID } from '@/lib/config/tenant'
import { getOpsCheckDetails, type OpsCheckRow } from '@/services/opsMonitorService'

/** Records behind one data check (drill-down, loads on click) */
export async function getOpsCheckDetailsAction(check: string): Promise<{ success: boolean; rows?: OpsCheckRow[]; error?: string }> {
  const { profile } = await requireSession()
  if (!canAccessOpsMonitor(profile)) return { success: false, error: 'Not allowed.' }
  if (!/^[a-z_]{3,40}$/.test(check)) return { success: false, error: 'Unknown check.' }
  try {
    return { success: true, rows: await getOpsCheckDetails(profile.tenant_id || DEFAULT_TENANT_ID, check) }
  } catch (e) {
    return { success: false, error: e instanceof Error ? e.message : String(e) }
  }
}
