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

async function register(username) {
  return request('/auth/register', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ username, password: 'Test1234', name: username, role: 'STUDENT', lang: 'ru' }),
  });
}

function socketFor(accessToken) {
  return io(baseUrl, { transports: ['websocket'], auth: { token: accessToken } });
}

function waitConnected(socket) {
  return new Promise((resolve, reject) => {
    socket.on('connect', resolve);
    socket.on('connect_error', reject);
  });
}

function ack(socket, event, body) {
  return new Promise((resolve, reject) => {
    socket.timeout(5000).emit(event, body, (error, response) => {
      if (error) reject(error);
      else resolve(response);
    });
  });
}

async function main() {
  const a = await register(`fa_${suffix}`);
  const b = await register(`fb_${suffix}`);
  const authA = { Authorization: `Bearer ${a.accessToken}`, 'Content-Type': 'application/json' };
  const authB = { Authorization: `Bearer ${b.accessToken}`, 'Content-Type': 'application/json' };

  await request('/friends/request', {
    method: 'POST',
    headers: authA,
    body: JSON.stringify({ username: b.user.username }),
  });
  const incoming = await request('/friends/incoming', { headers: authB });
  if (!incoming.some((row) => row.user?.id === a.user.id)) throw new Error('Incoming request missing');

  await request(`/friends/${a.user.id}/accept`, { method: 'POST', headers: authB });
  const aFriends = await request('/friends', { headers: authA });
  const bFriends = await request('/friends', { headers: authB });
  if (!aFriends.some((friend) => friend.id === b.user.id) || !bFriends.some((friend) => friend.id === a.user.id)) {
    throw new Error('Accepted friendship is not visible to both users');
  }

  const socketA = socketFor(a.accessToken);
  const socketB = socketFor(b.accessToken);
  await Promise.all([waitConnected(socketA), waitConnected(socketB)]);

  await ack(socketA, 'presence:ping', {});
  let challenge;
  const received = new Promise((resolve) => socketB.once('challenge:received', resolve));
  const created = await ack(socketA, 'challenge:create', { friendId: b.user.id, base: 300, inc: 0 });
  if (!created.ok) throw new Error('Challenge creation failed');
  challenge = await received;

  const accepted = await ack(socketB, 'challenge:accept', { challengeId: challenge.id });
  if (!accepted.ok || !accepted.game?.id) throw new Error('Challenge acceptance failed');
  const gameId = accepted.game.id;

  await ack(socketA, 'game:join', { gameId });
  await ack(socketB, 'game:join', { gameId });
  const chat = await ack(socketA, 'chat:quick', { gameId, phraseId: 'good-game' });
  if (chat.message?.text !== 'Хорошая партия!') throw new Error('Quick chat returned unexpected text');

  console.log(JSON.stringify({
    friendshipAccepted: true,
    challengeCreated: true,
    gameId,
    quickChat: chat.message.text,
  }));
  socketA.close();
  socketB.close();
}

main().catch((error) => {
  console.error(error.stack || error.message);
  process.exitCode = 1;
});
