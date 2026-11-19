// src/lib/db-utils.ts
// =============================================================================
// Robust Database Pagination & Projection Utilities
// Addresses: SCL-02 (silent partial data corruption on pagination error)
//
// Supabase (PostgREST) returns at most `max_rows` rows per request (1,000 by
// default). Any `.limit(N)` above that is silently capped, so large reads MUST
// go through fetchAllWithPagination.
// =============================================================================

type PageResult = { data: unknown[] | null; error: { message: string } | null }

/** A Supabase query builder (anything exposing order() and range()). */
type RangeableQuery = {
  range: (from: number, to: number) => PromiseLike<PageResult>
  order?: (column: string, options?: { ascending?: boolean }) => RangeableQuery
}

/**
 * Builds a fresh query for every page. Supabase builders are mutable, so a
 * new builder per page is required to fetch pages concurrently.
 */
export type QueryFactory = () => RangeableQuery

export type PaginationOptions = {
  /** Rows per request. Keep at or below the PostgREST max_rows (default 1000). */
  batchSize?: number
  /** Hard safety cap to prevent OOM (default 50,000). */
  maxRows?: number
  /** Pages fetched concurrently per wave (default 4). Factory form only. */
  concurrency?: number
  /**
   * Unique tie-breaker column appended to ORDER BY so page boundaries are
   * deterministic (default 'id'). Pass null for tables without an id column.
   */
  tieBreaker?: string | null
}

async function fetchPage<T>(query: RangeableQuery, offset: number, limit: number): Promise<T[]> {
  const { data, error } = await query.range(offset, offset + limit - 1)
  if (error) {
    console.error(`[fetchAllWithPagination] Failure at offset ${offset}:`, error.message)
    throw new Error(`Database query failed during pagination: ${error.message}`)
  }
  return (data || []) as T[]
}

function withTieBreaker(query: RangeableQuery, tieBreaker: string | null): RangeableQuery {
  if (!tieBreaker || typeof query.order !== 'function') return query
  return query.order(tieBreaker, { ascending: true })
}

/**
 * Fetches every row of a Supabase query in batches.
 *
 * - Throws on any page failure, so callers never process partial data.
 * - Appends a unique ORDER BY tie-breaker so rows are never duplicated or
 *   skipped between pages.
 * - When given a factory (`() => query`), fetches the first page alone and,
 *   only if it is full, the remaining pages concurrently in waves (a 10-page
 *   read takes ~4 round trips; a read that fits in one page costs 1 request).
 *
 * @example
 *   const visits = await fetchAllWithPagination(() =>
 *     supabase.from('visits').select('id, rep_id, visit_date').eq('tenant_id', tenantId)
 *   )
 */
export async function fetchAllWithPagination<T = unknown>(
  queryOrFactory: RangeableQuery | QueryFactory,
  options?: PaginationOptions
): Promise<T[]> {
  const limit = options?.batchSize || 1000
  const maxRows = options?.maxRows || 50000
  const tieBreaker = options?.tieBreaker === undefined ? 'id' : options.tieBreaker

  const capError = () => new Error(
    `[fetchAllWithPagination] Dataset exceeded maximum safety cap of ${maxRows} rows. Add tighter date/entity filters or increase maxRows explicitly.`
  )

  // ── Factory form: concurrent waves of pages ──
  if (typeof queryOrFactory === 'function') {
    const factory = queryOrFactory as QueryFactory
    const concurrency = Math.max(1, options?.concurrency || 4)
    // First page alone: most reads (one rep's doctors, one month's rollup) fit
    // in a single page, so firing 4 pages up front wasted 3 requests per read
    // and slowed every page down at the database. Only a full first page
    // means there is more to fetch; the rest is then fetched in parallel waves.
    const first = await fetchPage<T>(withTieBreaker(factory(), tieBreaker), 0, limit)
    if (first.length < limit) return first
    if (limit >= maxRows) throw capError()

    const pages: T[][] = [first]
    let offset = limit

    while (true) {
      const wave: Promise<T[]>[] = []
      for (let i = 0; i < concurrency && offset < maxRows; i++) {
        wave.push(fetchPage<T>(withTieBreaker(factory(), tieBreaker), offset, limit))
        offset += limit
      }
      if (wave.length === 0) throw capError()

      const results = await Promise.all(wave)
      pages.push(...results)
      if (results.some(r => r.length < limit)) break
      if (offset >= maxRows) throw capError()
    }

    // Drop everything after the first short page (later pages are empty).
    const out: T[] = []
    for (const page of pages) {
      out.push(...page)
      if (page.length < limit) break
    }
    return out
  }

  // ── Single-builder form: sequential pages (same builder is mutated per page) ──
  const query = withTieBreaker(queryOrFactory, tieBreaker)
  const allData: T[] = []
  let offset = 0

  while (true) {
    if (offset >= maxRows) throw capError()
    const page = await fetchPage<T>(query, offset, limit)
    allData.push(...page)
    if (page.length < limit) break
    offset += limit
  }

  return allData
}
