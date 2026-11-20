import pg from 'pg';

const pool = new pg.Pool({
  host: '8.231.89.226',
  port: 5432,
  user: 'postgres',
  password: 'PrezoDb2026Secure!',
  database: 'postgres',
  ssl: false,
});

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
