// Checks used when a doctor is onboarded. Kept out of actions.ts so that file stays small.
import type { SupabaseClient } from '@supabase/supabase-js'

/** True when the representative belongs to the doctor's division (or is unknown, which the other checks catch). */
export async function repBelongsToDivision(supabase: SupabaseClient, tenantId: string, repId: string, division: string): Promise<boolean> {
  const { data: rep } = await supabase.from('employees').select('division').eq('id', repId).eq('tenant_id', tenantId).maybeSingle()
  return !rep || (rep.division || '').toLowerCase() === division.toLowerCase()
}
