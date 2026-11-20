// Loads the Prezo demo database (schema, synthetic seed, checks) into AlloyDB or any PostgreSQL.
// Usage: node scripts/load_alloydb.mjs [all|reset|schema|seed|verify] [--yes]
//   all    = reset + schema + seed + verify   (needs --yes: it DROPS the Prezo tables first)
//   reset  = drop the Prezo tables             (needs --yes)
// Connection: DATABASE_URL in .env.local, or ALLOYDB_HOST/USER/PASSWORD/DATABASE. Never a default password.
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import pg from 'pg'
import { dbConfig, describeTarget, loadEnvFile } from './lib/prezo_db_config.mjs'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const sql = (f) => fs.readFileSync(path.join(root, 'db', 'alloydb', f), 'utf8')
const step = process.argv[2] && !process.argv[2].startsWith('--') ? process.argv[2] : 'all'
const yes = process.argv.includes('--yes')

function show(res) {
  for (const r of Array.isArray(res) ? res : [res]) {
    if (r.rows && r.rows.length && r.fields?.length) console.table(r.rows)
  }
}

async function main() {
  loadEnvFile(path.join(root, '.env.local'))
  const cfg = dbConfig()
  console.log(`Target: ${describeTarget(cfg)}`)
  const destructive = step === 'all' || step === 'reset'
  if (destructive && !yes) {
    console.error('This DROPS the Prezo demo tables on the target above. Re-run with --yes to confirm.')
    process.exit(2)
  }
  const client = new pg.Client(cfg)
  await client.connect()
  try {
    if (destructive) { await client.query(sql('00_reset.sql')); console.log('reset: done') }
    if (step === 'all' || step === 'schema') { await client.query(sql('01_schema.sql')); console.log('schema: done (01_schema.sql)') }
    if (step === 'all' || step === 'seed') { await client.query(sql('02_seed.sql')); console.log('seed: done (02_seed.sql, synthetic data)') }
    if (step === 'all' || step === 'verify') { console.log('\nverify (03_verify.sql). Expected values are in the comments of that file:'); show(await client.query(sql('03_verify.sql'))) }
  } finally {
    await client.end()
  }
}

main().catch((e) => { console.error(`Failed: ${e.message}`); process.exit(1) })
