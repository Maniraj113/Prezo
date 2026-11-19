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
  await pool.query("NOTIFY pgrst, 'reload schema';");
  console.log('Sent NOTIFY pgrst');
  await pool.end();
}

run().catch(console.error);
