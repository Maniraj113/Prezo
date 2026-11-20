// One pooled connection to the Prezo database (AlloyDB, or any PostgreSQL such as a local Docker one).
import { Pool, type QueryResultRow } from 'pg'

const g = globalThis as unknown as { __prezoPool?: Pool }

function buildPool(): Pool {
  const ssl = process.env.PGSSL === 'true' ? { rejectUnauthorized: false } : false
  const url = process.env.DATABASE_URL
  if (url) return new Pool({ connectionString: url, ssl, max: 5, connectionTimeoutMillis: 8000 })
  const host = process.env.ALLOYDB_HOST || process.env.PGHOST
  if (!host) throw new Error('Database not configured. Set DATABASE_URL (see .env.example).')
  return new Pool({
    host,
    port: Number(process.env.ALLOYDB_PORT || process.env.PGPORT || 5432),
    user: process.env.ALLOYDB_USER || process.env.PGUSER || 'postgres',
    password: process.env.ALLOYDB_PASSWORD || process.env.PGPASSWORD,
    database: process.env.ALLOYDB_DATABASE || process.env.PGDATABASE || 'postgres',
    ssl, max: 5, connectionTimeoutMillis: 8000,
  })
}

export function getPool(): Pool {
  if (!g.__prezoPool) g.__prezoPool = buildPool()
  return g.__prezoPool
}

export async function q<T extends QueryResultRow>(text: string, params: unknown[] = []): Promise<T[]> {
  return (await getPool().query<T>(text, params)).rows
}
