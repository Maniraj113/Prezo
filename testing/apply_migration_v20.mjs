import pg from 'pg';
import fs from 'fs';

const pool = new pg.Pool({
  host: '8.231.89.226',
  port: 5432,
  user: 'postgres',
  password: 'PrezoDb2026Secure!',
  database: 'postgres',
  ssl: false,
});

async function run() {
  console.log('Reading migration_v20_reporting_rollups.sql...');
  let sql = fs.readFileSync('db/migrations/migration_v20_reporting_rollups.sql', 'utf8');
  
  // Cast max(v.visit_date) to timestamptz
  sql = sql.replace(/max\(v\.visit_date\)\s+AS last_visit/g, 'max(v.visit_date)::timestamptz AS last_visit');

  console.log('Applying migration_v20 to AlloyDB...');
  await pool.query(sql);
  console.log('migration_v20 applied successfully!');

  const res = await pool.query(`
    SELECT routine_name 
    FROM information_schema.routines 
    WHERE routine_schema = 'public' 
      AND routine_name = 'rpt_daily_rep_counts';
  `);
  console.log('Verified rpt_daily_rep_counts in DB:', res.rows.map(r => r.routine_name));

  await pool.end();
}

run().catch(console.error);
