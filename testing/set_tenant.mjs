import pg from 'pg';
import { dbConfig, loadEnvFile } from './lib/prezo_db_config.mjs';
loadEnvFile('.env.local');

const pool = new pg.Pool(dbConfig());

async function run() {
  const tenantId = 'bc9186de-1ef3-4064-82e3-7d33b5bc9aac';
  await pool.query(`ALTER TABLE daily_plans ADD COLUMN IF NOT EXISTS tenant_id text DEFAULT '${tenantId}';`);
  await pool.query(`ALTER TABLE sales_logs ADD COLUMN IF NOT EXISTS tenant_id text DEFAULT '${tenantId}';`);
  await pool.query(`UPDATE daily_plans SET tenant_id = '${tenantId}';`);
  await pool.query(`UPDATE sales_logs SET tenant_id = '${tenantId}';`);
  console.log('Updated daily_plans and sales_logs tenant_id');
  await pool.end();
}

run().catch(console.error);
