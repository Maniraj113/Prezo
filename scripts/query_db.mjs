// scripts/query_db.mjs
// Quick AlloyDB query tool for Prezo
import pg from 'pg';

const host = process.env.ALLOYDB_HOST || '8.231.89.226';
const port = parseInt(process.env.ALLOYDB_PORT || '5432', 10);
const user = process.env.ALLOYDB_USER || 'postgres';
const password = process.env.ALLOYDB_PASSWORD || 'PrezoDb2026Secure!';
const database = process.env.ALLOYDB_DATABASE || 'postgres';

const input = process.argv[2] || 'tables';

async function main() {
  const client = new pg.Client({ host, port, user, password, database, ssl: false });
  await client.connect();

  let sql = input;
  if (input === 'tables') {
    sql = `
      SELECT table_name, 
             (xpath('/row/cnt/text()', xml_count))[1]::text::int as row_count
      FROM (
        SELECT table_name, 
               query_to_xml(format('select count(*) as cnt from %I', table_name), false, true, '') as xml_count
        FROM information_schema.tables
        WHERE table_schema = 'public' AND table_type = 'BASE TABLE'
      ) t
      ORDER BY table_name;
    `;
  } else if (input === 'doctors') {
    sql = `SELECT id, name, specialty, city, classification, commitment_status FROM doctors LIMIT 10;`;
  } else if (input === 'talk_cards') {
    sql = `
      SELECT t.id, d.name AS doctor_name, t.spark_line, t.spark_language, jsonb_array_length(t.items) AS items_count
      FROM talk_cards t
      JOIN doctors d ON d.id = t.doctor_id;
    `;
  } else if (input === 'signals') {
    sql = `
      SELECT s.id, d.name AS doctor_name, s.signal_type, s.detail, s.status
      FROM doctor_signals s
      JOIN doctors d ON d.id = s.doctor_id;
    `;
  }

  console.log(`\nExecuting: ${sql.trim()}\n`);
  const res = await client.query(sql);
  console.table(res.rows);
  console.log(`Total rows returned: ${res.rows.length}`);

  await client.end();
}

main().catch(err => {
  console.error("Query error:", err.message);
  process.exit(1);
});
