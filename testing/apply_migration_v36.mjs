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
  const fullSql = fs.readFileSync('db/migrations/migration_v36_data_standards_ceo_people.sql', 'utf8');

  // Split out sections 8 and 9 (the DO $mig$ blocks) and apply the rest
  // Lines before line 385: Sections 1-7
  const part1 = fullSql.slice(0, fullSql.indexOf('-- 8. Vacant reps stay'));
  // Section 10 onwards
  const part2 = fullSql.slice(fullSql.indexOf('-- 10. Visits per visitor'));

  console.log('Applying Part 1 (app_ceo_people, app_my_coverage, app_manager_hq_visits, app_vacant_positions)...');
  await pool.query(part1);
  console.log('Part 1 applied successfully!');

  console.log('Applying Part 2 (rpt_visits_breakdown)...');
  await pool.query(part2);
  console.log('Part 2 applied successfully!');

  const res = await pool.query(`
    SELECT routine_name 
    FROM information_schema.routines 
    WHERE routine_schema = 'public' 
      AND routine_name IN ('app_ceo_people', 'app_my_coverage', 'app_manager_hq_visits', 'app_vacant_positions', 'rpt_visits_breakdown');
  `);
  console.log('Verified functions in DB:', res.rows.map(r => r.routine_name));

  await pool.end();
}

run().catch(console.error);
