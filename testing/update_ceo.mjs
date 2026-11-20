import pg from 'pg';
import { dbConfig, loadEnvFile } from './lib/prezo_db_config.mjs';
loadEnvFile('.env.local');

async function main() {
  const client = new pg.Client(dbConfig());
  await client.connect();
  const res = await client.query("UPDATE employees SET name = 'Maniraj' WHERE employee_id = 'EMP-001' OR role = 'ceo' RETURNING id, name, role, employee_id;");
  console.log('Updated CEO:', res.rows);
  await client.end();
}

main().catch(console.error);
