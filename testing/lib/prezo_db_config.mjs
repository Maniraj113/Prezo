// Shared database settings for Prezo scripts. Reads .env.local if present. No defaults for host or password.
import fs from 'node:fs'

export function loadEnvFile(file = '.env.local', env = process.env) {
  if (!fs.existsSync(file)) return
  for (const line of fs.readFileSync(file, 'utf8').split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)\s*$/)
    if (!m || line.trim().startsWith('#')) continue
    if (env[m[1]] === undefined || env[m[1]] === '') env[m[1]] = m[2].replace(/^['"]|['"]$/g, '')
  }
}

export function dbConfig(env = process.env) {
  const ssl = env.PGSSL === 'true' ? { rejectUnauthorized: false } : false
  if (env.DATABASE_URL) return { connectionString: env.DATABASE_URL, ssl, connectionTimeoutMillis: 35000 }
  const host = env.ALLOYDB_HOST || env.PGHOST
  if (!host) throw new Error('Database not configured. Set DATABASE_URL in .env.local (see .env.example).')
  return {
    host,
    port: Number(env.ALLOYDB_PORT || env.PGPORT || 5432),
    user: env.ALLOYDB_USER || env.PGUSER || 'postgres',
    password: env.ALLOYDB_PASSWORD || env.PGPASSWORD,
    database: env.ALLOYDB_DATABASE || env.PGDATABASE || 'postgres',
    ssl,
    connectionTimeoutMillis: 35000,
  }
}

/** Human-readable target with no password, for the "are you sure" line. */
export function describeTarget(cfg) {
  if (cfg.connectionString) { try { const u = new URL(cfg.connectionString); return `${u.hostname}:${u.port || 5432}${u.pathname}` } catch { return '(DATABASE_URL)' } }
  return `${cfg.host}:${cfg.port}/${cfg.database}`
}
