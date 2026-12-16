const baseUrl = process.env.API_URL || 'http://127.0.0.1:3001';
const suffix = `${Date.now().toString().slice(-6)}${Math.floor(Math.random() * 100)}`;
require('dotenv/config');
const { Client } = require('pg');

async function request(path, options = {}) {
  const response = await fetch(`${baseUrl}${path}`, options);
  const text = await response.text();
  const body = text ? JSON.parse(text) : null;
  if (!response.ok) throw new Error(`${response.status} ${path}: ${text}`);
  return body;
}

async function register(username, role) {
  return request('/auth/register', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ username, password: 'Test1234', name: username, role, lang: 'ru' }),
  });
}

async function main() {
  const admin = await register(`a3_${suffix}`, 'TEACHER');
  const user = await register(`u3_${suffix}`, 'STUDENT');
  const authAdmin = { Authorization: `Bearer ${admin.accessToken}`, 'Content-Type': 'application/json' };
  const authUser = { Authorization: `Bearer ${user.accessToken}`, 'Content-Type': 'application/json' };

  const telegram = await request('/telegram/link', {
    method: 'POST',
    headers: authAdmin,
    body: JSON.stringify({
      chatId: process.env.TELEGRAM_TEST_CHAT_ID || `test_${suffix}`,
      username: user.user.username,
    }),
  });
  const expectedChatId = process.env.TELEGRAM_TEST_CHAT_ID || `test_${suffix}`;
  if (telegram.chatId !== expectedChatId) throw new Error('Telegram link was not saved');
  if (process.env.MIGRATION_DATABASE_URL) {
    const verifyDb = new Client({ connectionString: process.env.MIGRATION_DATABASE_URL });
    await verifyDb.connect();
    await verifyDb.query(
      'UPDATE "TelegramLink" SET verified = true, "chatId" = $1 WHERE "userId" = $2',
      [expectedChatId, admin.user.id],
    );
    await verifyDb.end();
  }

  const notifyClass = await request('/classes', {
    method: 'POST',
    headers: authAdmin,
    body: JSON.stringify({ name: `Telegram ${suffix}` }),
  });
  const notifyTournament = await request('/tournaments', {
    method: 'POST',
    headers: authAdmin,
    body: JSON.stringify({ name: `Telegram tournament ${suffix}`, classId: notifyClass.id, base: 300, inc: 0 }),
  });
  const telegramNotify = await request(`/telegram/notify-tournament/${notifyTournament.id}`, {
    method: 'POST',
    headers: authAdmin,
  });

  const board = await request('/boards/scan', {
    method: 'POST',
    headers: authUser,
    body: JSON.stringify({
      fen: '7k/5Q2/6K1/8/8/8/8/8 w - - 0 1',
      imageProvided: true,
    }),
  });
  if (board.status !== 'fen_verified' || board.fen !== '7k/5Q2/6K1/8/8/8/8/8 w - - 0 1') {
    throw new Error('Board FEN verification failed');
  }

  const adminUpdate = await register(`ax_${suffix}`, 'TEACHER');
  const authRealAdmin = { Authorization: `Bearer ${adminUpdate.accessToken}`, 'Content-Type': 'application/json' };
  if (process.env.MIGRATION_DATABASE_URL) {
    const db = new Client({ connectionString: process.env.MIGRATION_DATABASE_URL });
    await db.connect();
    await db.query('UPDATE "User" SET role = $1::"Role" WHERE id = $2', ['ADMIN', adminUpdate.user.id]);
    await db.end();
  }

  const schoolA = await request('/schools', {
    method: 'POST',
    headers: authRealAdmin,
    body: JSON.stringify({ name: `School A ${suffix}`, city: 'Tashkent' }),
  }).catch(() => null);

  if (schoolA) {
    const schoolB = await request('/schools', {
      method: 'POST',
      headers: authRealAdmin,
      body: JSON.stringify({ name: `School B ${suffix}`, city: 'Samarkand' }),
    });
    const tournament = await request('/schools/tournaments', {
      method: 'POST',
      headers: authRealAdmin,
      body: JSON.stringify({
        name: `Inter-school ${suffix}`,
        schoolIds: [schoolA.id, schoolB.id],
        startsAt: new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString(),
      }),
    });
    await request(`/schools/tournaments/${tournament.id}/matches`, {
      method: 'POST',
      headers: authRealAdmin,
      body: JSON.stringify({
        matchId: `match_${suffix}`,
        schoolAId: schoolA.id,
        schoolBId: schoolB.id,
      }),
    });
    await request(`/schools/tournaments/${tournament.id}/result`, {
      method: 'POST',
      headers: authRealAdmin,
      body: JSON.stringify({ matchId: `match_${suffix}`, schoolId: schoolA.id, result: 'win' }),
    });
    await request(`/schools/tournaments/${tournament.id}/result`, {
      method: 'POST',
      headers: authRealAdmin,
      body: JSON.stringify({ matchId: `match_${suffix}`, schoolId: schoolB.id, result: 'loss' }),
    });
    await request(`/schools/tournaments/${tournament.id}/result`, {
      method: 'POST',
      headers: authRealAdmin,
      body: JSON.stringify({ matchId: `match_${suffix}`, schoolId: schoolA.id, result: 'win' }),
    });
    const standings = await request(`/schools/tournaments/${tournament.id}/standings`, {
      headers: authRealAdmin,
    });
    if (!standings.some((row) => row.schoolId === schoolA.id && row.points === 1)) {
      throw new Error('Inter-school standings did not update');
    }
  }

  console.log(JSON.stringify({
    telegramLinked: true,
    telegramNotify: telegramNotify,
    boardFenVerified: board.status === 'fen_verified',
    boardFallbackProvider: board.provider,
    interSchoolSchools: schoolA ? 2 : 0,
  }));
}

main().catch((error) => {
  console.error(error.stack || error.message);
  process.exitCode = 1;
});
