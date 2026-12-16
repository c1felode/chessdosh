const { io } = require('socket.io-client');

const baseUrl = process.env.API_URL || 'http://127.0.0.1:3001';
const suffix = `${Date.now()}${Math.floor(Math.random() * 1000)}`;

async function request(path, options = {}) {
  let response;
  try {
    response = await fetch(`${baseUrl}${path}`, options);
  } catch (error) {
    throw new Error(`Fetch failed for ${path}: ${error.cause?.code || error.message}`);
  }
  const text = await response.text();
  let body = text ? JSON.parse(text) : null;
  if (!response.ok) throw new Error(`${response.status} ${path}: ${text}`);
  return body;
}

async function register(username, role) {
  return request('/auth/register', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      username,
      password: 'Test1234',
      name: username,
      role,
      lang: 'ru',
    }),
  });
}

function socketFor(accessToken) {
  return io(baseUrl, {
    transports: ['websocket'],
    auth: { token: accessToken },
  });
}

function emitAck(socket, event, body) {
  return new Promise((resolve, reject) => {
    socket.timeout(5000).emit(event, body, (error, response) => {
      if (error) reject(error);
      else resolve(response);
    });
  });
}

async function main() {
  const teacher = await register(`teacher_${suffix}`, 'TEACHER');
  const white = await register(`white_${suffix}`, 'STUDENT');
  const black = await register(`black_${suffix}`, 'STUDENT');

  const auth = (token) => ({ Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' });
  const createdClass = await request('/classes', {
    method: 'POST',
    headers: auth(teacher.accessToken),
    body: JSON.stringify({ name: `Final check ${suffix}` }),
  });
  await request('/classes/join', {
    method: 'POST',
    headers: auth(white.accessToken),
    body: JSON.stringify({ code: createdClass.code }),
  });
  await request('/classes/join', {
    method: 'POST',
    headers: auth(black.accessToken),
    body: JSON.stringify({ code: createdClass.code }),
  });

  const tournament = await request('/tournaments', {
    method: 'POST',
    headers: auth(teacher.accessToken),
    body: JSON.stringify({ name: `Final tournament ${suffix}`, classId: createdClass.id, base: 300, inc: 0 }),
  });
  await request(`/tournaments/${tournament.id}/join`, { method: 'POST', headers: auth(white.accessToken) });
  await request(`/tournaments/${tournament.id}/join`, { method: 'POST', headers: auth(black.accessToken) });
  await request(`/tournaments/${tournament.id}/start`, { method: 'POST', headers: auth(teacher.accessToken) });

  const tournamentDetail = await request(`/tournaments/${tournament.id}`, { headers: auth(teacher.accessToken) });
  const pairings = tournamentDetail.pairings || [];
  if (pairings.length !== 1 || !pairings[0].gameId) throw new Error('Tournament did not create its first-round game');
  const gameId = pairings[0].gameId;

  const whiteSocket = socketFor(white.accessToken);
  const blackSocket = socketFor(black.accessToken);
  await new Promise((resolve, reject) => {
    let connected = 0;
    const done = () => { connected += 1; if (connected === 2) resolve(); };
    whiteSocket.on('connect', done);
    blackSocket.on('connect', done);
    whiteSocket.on('connect_error', reject);
    blackSocket.on('connect_error', reject);
  });

  await emitAck(whiteSocket, 'game:join', { gameId });
  await emitAck(blackSocket, 'game:join', { gameId });
  await emitAck(whiteSocket, 'game:move', { gameId, from: 'e2', to: 'e4' });
  await emitAck(blackSocket, 'game:move', { gameId, from: 'e7', to: 'e5' });
  await emitAck(whiteSocket, 'game:move', { gameId, from: 'f2', to: 'f4' });

  const live = await request(`/games/${gameId}`, { headers: auth(white.accessToken) });
  if (live.opening.title !== "King's Gambit") throw new Error(`Opening title mismatch: ${live.opening.title}`);

  await emitAck(blackSocket, 'game:resign', { gameId });
  await new Promise((resolve) => setTimeout(resolve, 1000));

  const archived = await request(`/games/${gameId}`, { headers: auth(white.accessToken) });
  if (archived.status !== 'FINISHED' || archived.opening.title !== "King's Gambit") {
    throw new Error('Archived game did not preserve the opening title');
  }

  const coach = await request('/coach/explain', {
    method: 'POST',
    headers: auth(white.accessToken),
    body: JSON.stringify({
      gameId,
      fen: 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1',
      played: 'e4',
      best: 'd4',
      evalBefore: 0.2,
      evalAfter: -0.3,
      lang: 'ru',
    }),
  });
  if (!coach.text || !coach.source) throw new Error('Coach explanation response is incomplete');

  await request(`/tournaments/${tournament.id}/next-round`, { method: 'POST', headers: auth(teacher.accessToken) });
  const standings = await request(`/tournaments/${tournament.id}/standings`, { headers: auth(teacher.accessToken) });
  const whiteStanding = standings.find((row) => row.userId === white.user.id);
  if (!whiteStanding || whiteStanding.points !== 1) throw new Error('Tournament standings did not update');

  console.log(JSON.stringify({
    classId: createdClass.id,
    gameId,
    opening: live.opening.title,
    archivedOpening: archived.opening.title,
    coachSource: coach.source,
    standings,
  }));

  whiteSocket.close();
  blackSocket.close();
}

main().catch((error) => {
  console.error(error.stack || error.message);
  process.exitCode = 1;
});
