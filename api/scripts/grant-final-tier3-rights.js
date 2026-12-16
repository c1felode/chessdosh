require('dotenv/config');
const { Client } = require('pg');

async function main() {
  if (!process.env.MIGRATION_DATABASE_URL) throw new Error('MIGRATION_DATABASE_URL is not configured');
  const client = new Client({ connectionString: process.env.MIGRATION_DATABASE_URL });
  await client.connect();
  try {
    await client.query('GRANT SELECT, INSERT, UPDATE ON TABLE "TelegramLink" TO chessdosh_api');
    await client.query('GRANT SELECT, INSERT, UPDATE ON TABLE "TelegramLink" TO chessdosh_api');
    await client.query('GRANT SELECT, INSERT ON TABLE "BoardScan" TO chessdosh_api');
    await client.query('GRANT SELECT, INSERT ON TABLE "School" TO chessdosh_api');
    await client.query('GRANT SELECT, INSERT ON TABLE "InterSchoolTournament" TO chessdosh_api');
    await client.query('GRANT SELECT, INSERT, UPDATE ON TABLE "InterSchoolStanding" TO chessdosh_api');
    await client.query('GRANT SELECT, INSERT ON TABLE "InterSchoolResult" TO chessdosh_api');
    await client.query('GRANT SELECT, INSERT, UPDATE ON TABLE "InterSchoolMatch" TO chessdosh_api');
  } finally {
    await client.end();
  }
  console.log('Final Tier 3 privileges granted');
}

main().catch((error) => {
  console.error(error.message);
  process.exitCode = 1;
});
