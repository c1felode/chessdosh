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

async function main() {
  const teacher = await register(`t3t_${suffix}`, 'TEACHER');
  const student = await register(`t3s_${suffix}`, 'STUDENT');
  const opponent = await register(`t3o_${suffix}`, 'STUDENT');
  const teacherAuth = { Authorization: `Bearer ${teacher.accessToken}`, 'Content-Type': 'application/json' };
  const studentAuth = { Authorization: `Bearer ${student.accessToken}`, 'Content-Type': 'application/json' };

  const createdClass = await request('/classes', {
    method: 'POST',
    headers: teacherAuth,
    body: JSON.stringify({ name: `Tier3 ${suffix}` }),
  });
  await request('/classes/join', {
    method: 'POST',
    headers: studentAuth,
    body: JSON.stringify({ code: createdClass.code }),
  });
  await request('/classes/join', {
    method: 'POST',
    headers: { Authorization: `Bearer ${opponent.accessToken}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ code: createdClass.code }),
  });

  const dueAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString();
  const homework = await request('/homework', {
    method: 'POST',
    headers: teacherAuth,
    body: JSON.stringify({
      classId: createdClass.id,
      title: 'Fork practice',
      puzzleIds: ['p003'],
      lessonIds: ['fork'],
      dueAt,
    }),
  });
  const progress = await request(`/homework/${homework.id}/progress`, {
    method: 'POST',
    headers: studentAuth,
    body: JSON.stringify({ completedId: 'p003' }),
  });
  if (!progress.completed.includes('p003')) throw new Error('Homework progress was not saved');

  const tournament = await request('/tournaments', {
    method: 'POST',
    headers: teacherAuth,
    body: JSON.stringify({ name: `Playoff ${suffix}`, classId: createdClass.id, base: 300, inc: 0 }),
  });
  await request(`/tournaments/${tournament.id}/join`, { method: 'POST', headers: studentAuth });
  await request(`/tournaments/${tournament.id}/join`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${opponent.accessToken}`, 'Content-Type': 'application/json' },
  });
  const singleBracket = await request(`/tournaments/${tournament.id}/playoff`, {
    method: 'POST',
    headers: teacherAuth,
  });
  if (!singleBracket.rounds || !Array.isArray(singleBracket.rounds)) {
    throw new Error('Playoff bracket was not returned');
  }

  console.log(JSON.stringify({
    homeworkId: homework.id,
    homeworkProgress: progress.completed,
    playoffRounds: singleBracket.rounds.length,
  }));
}

main().catch((error) => {
  console.error(error.stack || error.message);
  process.exitCode = 1;
});
