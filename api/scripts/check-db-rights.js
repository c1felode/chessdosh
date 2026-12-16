require('dotenv/config');
const { Client } = require('pg');

async function main() {
  if (!process.env.DATABASE_URL) throw new Error('DATABASE_URL is not configured');
  const client = new Client({ connectionString: process.env.DATABASE_URL });
  await client.connect();
  try {
    const role = await client.query('select current_user as role');
    const tables = await client.query(`
      select table_name,
             has_table_privilege(current_user, quote_ident(table_name), 'SELECT') as select_ok,
             has_table_privilege(current_user, quote_ident(table_name), 'INSERT') as insert_ok,
             has_table_privilege(current_user, quote_ident(table_name), 'UPDATE') as update_ok
      from information_schema.tables
      where table_schema = 'public' and table_type = 'BASE TABLE'
      order by table_name
    `);
    console.log(JSON.stringify({ role: role.rows[0].role, tables: tables.rows }));
  } finally {
    await client.end();
  }
}

main().catch((error) => {
  console.error(error.message);
  process.exitCode = 1;
});
