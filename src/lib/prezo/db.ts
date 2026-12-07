// One pooled connection to the Prezo database (AlloyDB Express, or any PostgreSQL such as a local Docker one).
// Short idleTimeoutMillis ensures connections close promptly so AlloyDB Express can scale to zero after 15m idle.
// Longer connectionTimeoutMillis + one-shot retry handles the ~20s cold wake-up from scale-to-zero gracefully.
import { Pool, type QueryResultRow } from 'pg'

const g = globalThis as unknown as { __prezoPool?: Pool }

const POOL_DEFAULTS = {
  max: 5,
  idleTimeoutMillis: 15_000,
  allowExitOnIdle: true,
  connectionTimeoutMillis: 35_000,
}

function buildPool(): Pool {
  const ssl = process.env.PGSSL === 'true' ? { rejectUnauthorized: false } : false
  const url = process.env.DATABASE_URL
  if (url) return new Pool({ connectionString: url, ssl, ...POOL_DEFAULTS })
  const host = process.env.ALLOYDB_HOST || process.env.PGHOST
  if (!host) throw new Error('Database not configured. Set DATABASE_URL (see .env.example).')
  return new Pool({
    host,
    port: Number(process.env.ALLOYDB_PORT || process.env.PGPORT || 5432),
    user: process.env.ALLOYDB_USER || process.env.PGUSER || 'postgres',
    password: process.env.ALLOYDB_PASSWORD || process.env.PGPASSWORD,
    database: process.env.ALLOYDB_DATABASE || process.env.PGDATABASE || 'postgres',
    ssl,
    ...POOL_DEFAULTS,
  })
}

export function getPool(): Pool {
  if (!g.__prezoPool) g.__prezoPool = buildPool()
  return g.__prezoPool
}

const TRANSIENT_CODES = new Set(['57P03', 'ECONNRESET', 'ETIMEDOUT', 'ECONNREFUSED', 'EPIPE'])

function isColdWakeError(err: unknown): boolean {
  if (!err || typeof err !== 'object') return false
  const e = err as { code?: string; message?: string }
  if (e.code && TRANSIENT_CODES.has(e.code)) return true
  const msg = (e.message ?? '').toLowerCase()
  return (
    msg.includes('starting up') ||
    msg.includes('connection timeout') ||
    msg.includes('connection terminated') ||
    msg.includes('econnreset')
  )
}

export async function q<T extends QueryResultRow>(text: string, params: unknown[] = []): Promise<T[]> {
  try {
    return (await getPool().query<T>(text, params)).rows
  } catch (err) {
    if (!isColdWakeError(err)) throw err
    // AlloyDB Express takes ~20s to wake from scale-to-zero; wait briefly and retry once.
    await new Promise((r) => setTimeout(r, 1500))
    return (await getPool().query<T>(text, params)).rows
  }
}
