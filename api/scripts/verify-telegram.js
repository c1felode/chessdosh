require('dotenv/config');

async function main() {
  if (!process.env.TELEGRAM_BOT_TOKEN) {
    throw new Error('TELEGRAM_BOT_TOKEN is not configured');
  }
  const response = await fetch(
    `https://api.telegram.org/bot${process.env.TELEGRAM_BOT_TOKEN}/getMe`,
    { signal: AbortSignal.timeout(8000) },
  );
  const data = await response.json();
  console.log(JSON.stringify({
    httpOk: response.ok,
    botOk: data.ok === true,
    botUsername: data.result?.username || null,
  }));
}

main().catch((error) => {
  console.error(error.message);
  process.exitCode = 1;
});
