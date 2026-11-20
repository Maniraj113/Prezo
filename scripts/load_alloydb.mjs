// scripts/load_alloydb.mjs
import pg from 'pg';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const rootDir = path.resolve(__dirname, '..');

const host = process.env.ALLOYDB_HOST || '8.231.89.226';
const port = parseInt(process.env.ALLOYDB_PORT || '5432', 10);
const user = process.env.ALLOYDB_USER || 'postgres';
const password = process.env.ALLOYDB_PASSWORD || 'PrezoDb2026Secure!';
const database = process.env.ALLOYDB_DATABASE || 'postgres';

async function main() {
  const client = new pg.Client({
    host,
    port,
    user,
    password,
    database,
    ssl: false,
    connectionTimeoutMillis: 10000,
  });

  console.log(`Connecting to AlloyDB at ${host}:${port} as ${user}...`);
  await client.connect();
  console.log("Connected successfully to AlloyDB!");

  const step = process.argv[2] || 'all';

  if (step === 'all' || step === 'schema') {
    console.log("\n--- Step 1: Running 01_schema.sql ---");
    const schemaSql = fs.readFileSync(path.join(rootDir, 'db', 'alloydb', '01_schema.sql'), 'utf-8');
    await client.query(schemaSql);
    console.log("01_schema.sql executed successfully.");

    // List tables
    const tableRes = await client.query(`
      SELECT table_name 
      FROM information_schema.tables 
      WHERE table_schema = 'public' AND table_type = 'BASE TABLE'
      ORDER BY table_name;
    `);
    console.log(`Tables found (${tableRes.rows.length}):`, tableRes.rows.map(r => r.table_name));

    // List views
    const viewRes = await client.query(`
      SELECT table_name 
      FROM information_schema.views 
      WHERE table_schema = 'public'
      ORDER BY table_name;
    `);
    console.log(`Views found (${viewRes.rows.length}):`, viewRes.rows.map(r => r.table_name));

    // List functions
    const funcRes = await client.query(`
      SELECT routine_name 
      FROM information_schema.routines 
      WHERE routine_schema = 'public' AND routine_type = 'FUNCTION'
      ORDER BY routine_name;
    `);
    console.log(`Functions found (${funcRes.rows.length}):`, funcRes.rows.map(r => r.routine_name));
  }

  if (step === 'all' || step === 'seed') {
    console.log("\n--- Step 2: Running 02_seed.sql ---");
    const seedSql = fs.readFileSync(path.join(rootDir, 'db', 'alloydb', '02_seed.sql'), 'utf-8');
    await client.query(seedSql);
    console.log("02_seed.sql executed successfully.");
  }

  if (step === 'all' || step === 'verify') {
    console.log("\n--- Step 3: Running 03_verify.sql queries ---");
    
    console.log("\n[Check 1: Row counts]");
    const q1 = await client.query(`
      SELECT 'employees' t, count(*) FROM employees UNION ALL SELECT 'doctors', count(*) FROM doctors
      UNION ALL SELECT 'products', count(*) FROM products UNION ALL SELECT 'visits', count(*) FROM visits
      UNION ALL SELECT 'daily_plans', count(*) FROM daily_plans UNION ALL SELECT 'sales_logs', count(*) FROM sales_logs
      UNION ALL SELECT 'doctor_signals', count(*) FROM doctor_signals UNION ALL SELECT 'content_library', count(*) FROM content_library
      UNION ALL SELECT 'talk_cards', count(*) FROM talk_cards UNION ALL SELECT 'share_events', count(*) FROM share_events;
    `);
    console.table(q1.rows);

    console.log("\n[Check 2: Age bands]");
    const q2 = await client.query(`SELECT age_band, count(*) FROM v_doctor_profile GROUP BY 1 ORDER BY 1;`);
    console.table(q2.rows);

    console.log("\n[Check 3: Committed doctors with no sales logged]");
    const q3 = await client.query(`
      SELECT d.name FROM doctors d
      WHERE d.commitment_status = 'committed' AND NOT EXISTS (SELECT 1 FROM sales_logs s WHERE s.doctor_id = d.id);
    `);
    console.table(q3.rows);

    console.log("\n[Check 4: Rep on leave today and no plan for them]");
    const q4 = await client.query(`
      SELECT e.name, e.status, (SELECT count(*) FROM daily_plans p WHERE p.rep_id = e.id AND p.plan_date = '2026-11-19') AS plans_today
      FROM employees e WHERE e.status = 'on_leave';
    `);
    console.table(q4.rows);

    console.log("\n[Check 5: Open signals that should drive a card]");
    const q5 = await client.query(`
      SELECT d.name, s.signal_type, s.detail FROM doctor_signals s JOIN doctors d ON d.id = s.doctor_id
      WHERE s.status = 'open' AND s.signal_type IN ('new_clinic','conference') ORDER BY 2, 1;
    `);
    console.table(q5.rows);

    console.log("\n[Check 6: Stalled doctors: 3+ met visits, still uncommitted]");
    const q6 = await client.query(`
      SELECT name, visit_count, age_band FROM v_doctor_profile
      WHERE commitment_status = 'uncommitted' AND visit_count >= 3 AND name IN ('DR. PRIYA SUBRAMANIAN','DR. NEHA RAJAN') ORDER BY 2 DESC;
    `);
    console.table(q6.rows);

    console.log("\n[Check 7: Value-led vs product-only commitment rate]");
    const q7 = await client.query(`SELECT * FROM v_value_vs_product_only;`);
    console.table(q7.rows);

    console.log("\n[Check 8: Today's plan per rep and fallback cards ready]");
    const q8a = await client.query(`
      SELECT e.name, count(*) AS pending_today FROM daily_plans p JOIN employees e ON e.id = p.rep_id
      WHERE p.plan_date = '2026-11-19' AND p.status = 'pending' GROUP BY 1 ORDER BY 1;
    `);
    console.table(q8a.rows);
    const q8b = await client.query(`
      SELECT d.name, c.spark_language, jsonb_array_length(c.items) AS items FROM talk_cards c JOIN doctors d ON d.id = c.doctor_id WHERE c.is_fallback;
    `);
    console.table(q8b.rows);

    console.log("\n[Check 9: Rule check: every card item and library row has a source link]");
    const q9 = await client.query(`
      SELECT 'library' AS kind, id FROM content_library WHERE source_url IS NULL OR source_url = ''
      UNION ALL SELECT 'card_item', c.id FROM talk_cards c, jsonb_array_elements(c.items) i WHERE coalesce(i->>'source_url','') = '';
    `);
    console.table(q9.rows);

    console.log("\n[Check 10: Team scope function]");
    const q10 = await client.query(`
      SELECT (SELECT count(*) FROM app_team_scope((SELECT id FROM employees WHERE role = 'ceo'))) AS ceo_scope,
             (SELECT count(*) FROM app_team_scope((SELECT id FROM employees WHERE emp_code = 'EMP-002'))) AS alpha_dm_scope;
    `);
    console.table(q10.rows);
  }

  await client.end();
  console.log("\nAll operations completed successfully!");
}

main().catch(err => {
  console.error("Execution error:", err);
  process.exit(1);
});
