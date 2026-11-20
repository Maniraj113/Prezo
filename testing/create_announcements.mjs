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
  await pool.query(`
    CREATE TABLE IF NOT EXISTS announcements (
      id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
      tenant_id text,
      title text NOT NULL,
      content text NOT NULL,
      priority text DEFAULT 'normal',
      category text DEFAULT 'general',
      created_at timestamptz DEFAULT now(),
      updated_at timestamptz DEFAULT now(),
      expires_at timestamptz,
      is_active int DEFAULT 1,
      created_by text,
      banner_type text,
      icon_type text,
      link_url text,
      link_text text,
      start_date timestamptz,
      display_priority int DEFAULT 0,
      target_role text,
      target_division text
    );
  `);
  console.log('Created announcements table in AlloyDB');
  await pool.end();
}

run().catch(console.error);
