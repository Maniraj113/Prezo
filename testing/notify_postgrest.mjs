import pg from 'pg';
import { dbConfig, loadEnvFile } from './lib/prezo_db_config.mjs';
loadEnvFile('.env.local');

const pool = new pg.Pool(dbConfig());

async function run() {
  await pool.query("NOTIFY pgrst, 'reload schema';");
  console.log('Sent NOTIFY pgrst');
  await pool.end();
}

run().catch(console.error);
