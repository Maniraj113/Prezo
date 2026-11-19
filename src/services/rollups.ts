// src/services/rollups.ts
// =============================================================================
// Visit linking (migration v20). Reporting numbers now come from one SQL call per
// screen (src/services/screenData.ts, migration v25): the old per-page rollup
// readers that re-ran an aggregation for every 1,000 rows were removed.
// =============================================================================

// Any Supabase client (typed or untyped) exposing rpc()
// eslint-disable-next-line @typescript-eslint/no-explicit-any -- rpc() overloads differ between typed and untyped clients
type RpcClient = { rpc: (...args: any[]) => any }

const MIGRATION_HINT =
  'Database migration v20 (db/migrations/migration_v20_reporting_rollups.sql) has not been applied to this database.'

/** Re-links the visit's daily plan and recomputes the doctor's converted_date in one transaction. */
export async function syncVisitLinks(supabase: RpcClient, visitId: string): Promise<void> {
  const { error } = await supabase.rpc('sync_visit_links', { p_visit_id: visitId })
  if (error) {
    if (/could not find the function|PGRST202/i.test(error.message || '')) {
      throw new Error(`${MIGRATION_HINT} (sync_visit_links)`)
    }
    throw new Error(`sync_visit_links failed: ${error.message}`)
  }
}
