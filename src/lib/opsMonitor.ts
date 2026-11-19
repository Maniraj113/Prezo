// src/lib/opsMonitor.ts
// Who may open the Ops Monitor (/dashboard/admin/monitor). Server-side only.
//
// OPS_MONITOR_ACCESS (runtime env, comma separated employee IDs and/or emails)
// changes the list without a code change. Default: CEO002 and the owner's email.

const DEFAULT_ACCESS = 'CEO002,admin2@prezo.example.com'

function accessList(): Set<string> {
  const raw = process.env.OPS_MONITOR_ACCESS || DEFAULT_ACCESS
  return new Set(raw.split(',').map(s => s.trim().toLowerCase()).filter(Boolean))
}

export function canAccessOpsMonitor(profile: { employee_id?: string | null; email?: string | null } | null | undefined): boolean {
  if (!profile) return false
  const allowed = accessList()
  const id = (profile.employee_id || '').trim().toLowerCase()
  const email = (profile.email || '').trim().toLowerCase()
  return (id !== '' && allowed.has(id)) || (email !== '' && allowed.has(email))
}
