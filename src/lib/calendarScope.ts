// src/lib/calendarScope.ts
// Who a calendar request may look at, decided on the server:
//   rep → own; area / division manager → their team; CEO / admin → all, or one division.
import { createClient } from '@/lib/supabase/server'
import { requireActor, getTeamMemberIds } from '@/lib/withAuth'

/** repId: one person's own visits (a manager's own visits, not their team's). division: one division. */
export type ScopeInput = { repId?: string | null; division?: string | null }

export async function resolveCalendarScope(input: ScopeInput): Promise<
  { ok: true; tenantId: string; repIds: string[] | null } | { ok: false; error: string }
> {
  const auth = await requireActor()
  if ('error' in auth) return { ok: false, error: auth.error || 'Unauthorized' }
  const { actor } = auth
  const isExec = actor.role === 'ceo' || actor.role === 'admin'
  const team = isExec ? null : await getTeamMemberIds(actor)

  if (input.repId) {
    if (!/^[0-9a-f-]{36}$/i.test(input.repId)) return { ok: false, error: 'Invalid rep' }
    if (team && !team.includes(input.repId)) return { ok: false, error: 'Forbidden' }
    return { ok: true, tenantId: actor.tenantId, repIds: [input.repId] }
  }
  if (team) return { ok: true, tenantId: actor.tenantId, repIds: team }
  if (input.division) {
    const supabase = await createClient()
    const { data, error } = await supabase.from('employees').select('id')
      .eq('tenant_id', actor.tenantId).ilike('division', input.division.replace(/[\\%_]/g, c => `\\${c}`))
    if (error) return { ok: false, error: error.message }
    return { ok: true, tenantId: actor.tenantId, repIds: (data || []).map(e => e.id) }
  }
  return { ok: true, tenantId: actor.tenantId, repIds: null }
}
