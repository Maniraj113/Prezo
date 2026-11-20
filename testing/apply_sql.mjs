// Applies one or more SQL files to the Prezo database, then asks PostgREST to reload its schema cache.
// Usage (from the repo root): node testing/apply_sql.mjs db/migrations/migration_v22_visit_cadence.sql [more.sql ...]
// Connection comes from .env.local (DATABASE_URL, or ALLOYDB_* variables). No credentials in this file.
import fs from 'node:fs'
import pg from 'pg'
import { dbConfig, describeTarget, loadEnvFile } from './lib/prezo_db_config.mjs'

loadEnvFile('.env.local')
const files = process.argv.slice(2)
if (files.length === 0) { console.error('Usage: node testing/apply_sql.mjs <file.sql> [more.sql ...]'); process.exit(2) }

const cfg = dbConfig()
console.log(`Target: ${describeTarget(cfg)}`)
const client = new pg.Client(cfg)
await client.connect()
try {
  for (const f of files) { await client.query(fs.readFileSync(f, 'utf8')); console.log(`applied: ${f}`) }
  await client.query("NOTIFY pgrst, 'reload schema'")
  console.log("sent: NOTIFY pgrst 'reload schema' (harmless if PostgREST is not used)")
} catch (e) {
  console.error(`Failed: ${e.message}${e.detail ? `\nDETAIL: ${e.detail}` : ''}`); process.exitCode = 1
} finally { await client.end() }
