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
  console.log('Ensuring roles authenticated, anon, service_role exist...');
  for (const role of ['authenticated', 'anon', 'service_role']) {
    try {
      await pool.query(`DO $$ BEGIN IF NOT EXISTS (SELECT FROM pg_catalog.pg_roles WHERE rolname = '${role}') THEN CREATE ROLE ${role}; END IF; END $$;`);
      await pool.query(`GRANT ${role} TO postgres;`);
      console.log(`Role ${role} ready`);
    } catch (e) {
      console.warn(`Error on role ${role}:`, e.message);
    }
  }

  console.log('Ensuring secondary_sales table exists...');
  await pool.query(`
    CREATE TABLE IF NOT EXISTS public.secondary_sales (
      id uuid DEFAULT gen_random_uuid() PRIMARY KEY,
      division text NOT NULL,
      headquarters text NOT NULL,
      stockist_id uuid,
      stockist_name text NOT NULL,
      product_id uuid,
      product_name text NOT NULL,
      category text NOT NULL,
      nrv numeric(10,2) NOT NULL,
      sec_qty integer DEFAULT 0 NOT NULL,
      fo_qty integer DEFAULT 0 NOT NULL,
      sec_value numeric(14,2) DEFAULT 0.00 NOT NULL,
      fo_value numeric(14,2) DEFAULT 0.00 NOT NULL,
      total_value numeric(14,2) DEFAULT 0.00 NOT NULL,
      month_year text NOT NULL,
      entered_by uuid,
      notes text,
      created_at timestamp with time zone DEFAULT now(),
      updated_at timestamp with time zone DEFAULT now(),
      tenant_id uuid DEFAULT 'bc9186de-1ef3-4064-82e3-7d33b5bc9aac'::uuid
    );
  `);

  console.log('Reading migration_v25_server_side_screens.sql...');
  let sql = fs.readFileSync('db/migrations/migration_v25_server_side_screens.sql', 'utf8');
  
  console.log('Applying migration_v25 to AlloyDB...');
  await pool.query(sql);
  console.log('migration_v25 applied successfully!');

  const res = await pool.query(`
    SELECT routine_name 
    FROM information_schema.routines 
    WHERE routine_schema = 'public' 
      AND routine_name IN ('app_team_scope', 'app_doctor_page', 'app_team_roster');
  `);
  console.log('Verified functions in DB:', res.rows.map(r => r.routine_name));

  await pool.end();
}

run().catch(console.error);
