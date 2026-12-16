const { io } = require('socket.io-client');

const baseUrl = process.env.API_URL || 'http://127.0.0.1:3001';
const suffix = `${Date.now().toString().slice(-6)}${Math.floor(Math.random() * 100)}`;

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

function socketFor(accessToken) {
  return io(baseUrl, { transports: ['websocket'], auth: { token: accessToken } });
}

function ack(socket, event, body) {
  return new Promise((resolve, reject) => {
    socket.timeout(5000).emit(event, body, (error, response) => {
      if (error) reject(error);
      else resolve(response);
    });
  });
}

function connected(socket) {
  return new Promise((resolve, reject) => {
    socket.on('connect', resolve);
    socket.on('connect_error', reject);
  });
}

async function main() {
  const teacher = await register(`t2t_${suffix}`, 'TEACHER');
  const white = await register(`t2w_${suffix}`, 'STUDENT');
  const black = await register(`t2b_${suffix}`, 'STUDENT');
  const auth = (token) => ({ Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' });

  const createdClass = await request('/classes', {
    method: 'POST',
    headers: auth(teacher.accessToken),
    body: JSON.stringify({ name: `Tier2 ${suffix}` }),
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

  const room = await request('/games', {
    method: 'POST',
    headers: auth(white.accessToken),
    body: JSON.stringify({ base: 300, inc: 0 }),
  });
  const socketWhite = socketFor(white.accessToken);
  const socketBlack = socketFor(black.accessToken);
  await Promise.all([connected(socketWhite), connected(socketBlack)]);
  await ack(socketWhite, 'game:join', { gameId: room.id });
  await ack(socketBlack, 'game:join', { gameId: room.id });
  await ack(socketWhite, 'game:move', { gameId: room.id, from: 'e2', to: 'e4' });
  await ack(socketBlack, 'game:move', { gameId: room.id, from: 'e7', to: 'e5' });
  await ack(socketWhite, 'game:move', { gameId: room.id, from: 'f2', to: 'f4' });
  await ack(socketBlack, 'game:resign', { gameId: room.id });
  await new Promise((resolve) => setTimeout(resolve, 1500));

  const collection = await request('/me/gambits', { headers: auth(white.accessToken) });
  if (!collection.gambits.some((entry) => entry.gambit === "King's Gambit")) {
    throw new Error('Gambit collection did not record King s Gambit');
  }

  const report = await request('/fairplay/report', {
    method: 'POST',
    headers: auth(white.accessToken),
    body: JSON.stringify({
      gameId: room.id,
      stats: { accuracy: 95, timingUniformity: 95, tabSwitches: 6 },
    }),
  });
  if (report.recorded !== 3) throw new Error('Fair-play report did not record all signals');

  const flags = await request(`/classes/${createdClass.id}/flags`, { headers: auth(teacher.accessToken) });
  if (!flags.some((flag) => flag.gameId === room.id)) throw new Error('Teacher could not see fair-play flags');

  console.log(JSON.stringify({
    gambitsFound: collection.found,
    reportedFlags: report.recorded,
    teacherFlags: flags.length,
  }));
  socketWhite.close();
  socketBlack.close();
}

main().catch((error) => {
  console.error(error.stack || error.message);
  process.exitCode = 1;
});
