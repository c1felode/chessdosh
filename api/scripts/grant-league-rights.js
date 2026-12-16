require('dotenv/config');
const { Client } = require('pg');

async function main() {
  if (!process.env.MIGRATION_DATABASE_URL) throw new Error('MIGRATION_DATABASE_URL is not configured');
  const client = new Client({ connectionString: process.env.MIGRATION_DATABASE_URL });
  await client.connect();
  try {
    await client.query('GRANT SELECT, INSERT, UPDATE ON TABLE "League" TO chessdosh_api');
    await client.query('GRANT SELECT, INSERT, UPDATE ON TABLE "LeagueStanding" TO chessdosh_api');
  } finally {
    await client.end();
  }
  console.log('League privileges granted');
}

main().catch((error) => {
  console.error(error.message);
  process.exitCode = 1;
});
