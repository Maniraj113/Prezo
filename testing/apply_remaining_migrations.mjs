import pg from 'pg';
import fs from 'fs';
import { dbConfig, loadEnvFile } from './lib/prezo_db_config.mjs';
loadEnvFile('.env.local');

const pool = new pg.Pool(dbConfig());

async function run() {
  for (const file of [
    'db/migrations/migration_v22_visit_cadence.sql',
    'db/migrations/migration_v39_work_activities.sql',
    'db/migrations/migration_v40_work_details_report.sql'
  ]) {
    try {
      console.log(`Applying ${file}...`);
      const sql = fs.readFileSync(file, 'utf8');
      await pool.query(sql);
      console.log(`Successfully applied ${file}`);
    } catch (e) {
      console.warn(`Error on ${file}:`, e.message);
    }
  }

  await pool.end();
}

run().catch(console.error);
