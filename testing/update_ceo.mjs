import pg from 'pg';

async function main() {
  const client = new pg.Client({
    host: '8.231.89.226',
    port: 5432,
    database: 'postgres',
    user: 'postgres',
    password: 'PrezoDb2026Secure!',
    ssl: false
  });
  await client.connect();
  const res = await client.query("UPDATE employees SET name = 'Maniraj' WHERE employee_id = 'EMP-001' OR role = 'ceo' RETURNING id, name, role, employee_id;");
  console.log('Updated CEO:', res.rows);
  await client.end();
}

main().catch(console.error);
