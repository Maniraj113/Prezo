import pg from 'pg';
import { dbConfig, loadEnvFile } from './lib/prezo_db_config.mjs';
loadEnvFile('.env.local');

const pool = new pg.Pool(dbConfig());

async function run() {
  const statements = [
    "ALTER TABLE doctors ADD COLUMN IF NOT EXISTS doctor_id text GENERATED ALWAYS AS ('DOC-' || substr(id::text, 1, 8)) STORED;",
    "ALTER TABLE doctors ADD COLUMN IF NOT EXISTS priority text DEFAULT 'core';",
    "ALTER TABLE doctors ADD COLUMN IF NOT EXISTS rep_employee_id text;"
  ];

  for (const sql of statements) {
    try {
      await pool.query(sql);
      console.log('Executed:', sql);
    } catch (e) {
      console.warn('Error on:', sql, e.message);
    }
  }

  console.log('Done!');
  await pool.end();
}

run().catch(console.error);
