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
  const teacher = await register(`lt_${suffix}`, 'TEACHER');
  const student = await register(`ls_${suffix}`, 'STUDENT');
  const teacherAuth = { Authorization: `Bearer ${teacher.accessToken}`, 'Content-Type': 'application/json' };
  const studentAuth = { Authorization: `Bearer ${student.accessToken}`, 'Content-Type': 'application/json' };

  const lessons = await request('/academy/lessons');
  if (lessons.length < 4) throw new Error('Academy lessons are incomplete');

  const puzzle = await request('/puzzles/:id/solve'.replace(':id', 'p001'), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ move: 'Qg7' }),
  });
  if (!puzzle.correct) throw new Error('Puzzle solution check failed');

  const createdClass = await request('/classes', {
    method: 'POST',
    headers: teacherAuth,
    body: JSON.stringify({ name: `League ${suffix}` }),
  });
  await request('/classes/join', {
    method: 'POST',
    headers: studentAuth,
    body: JSON.stringify({ code: createdClass.code }),
  });

  const now = new Date();
  const monthEnd = new Date(now);
  monthEnd.setUTCDate(monthEnd.getUTCDate() + 30);
  const weeklyEnd = new Date(now);
  weeklyEnd.setUTCDate(weeklyEnd.getUTCDate() + 7);

  const monthly = await request('/leagues', {
    method: 'POST',
    headers: teacherAuth,
    body: JSON.stringify({
      name: `Monthly ${suffix}`,
      kind: 'MONTHLY_CLASS',
      classId: createdClass.id,
      startsAt: now.toISOString(),
      endsAt: monthEnd.toISOString(),
    }),
  });
  const weekly = await request('/leagues', {
    method: 'POST',
    headers: teacherAuth,
    body: JSON.stringify({
      name: `Weekly ${suffix}`,
      kind: 'WEEKLY',
      startsAt: now.toISOString(),
      endsAt: weeklyEnd.toISOString(),
    }),
  });

  await request(`/leagues/${monthly.id}/join`, { method: 'POST', headers: studentAuth });
  await request(`/leagues/${weekly.id}/join`, { method: 'POST', headers: studentAuth });
  const monthlyStandings = await request(`/leagues/${monthly.id}/standings`, { headers: studentAuth });
  const weeklyStandings = await request(`/leagues/${weekly.id}/standings`, { headers: studentAuth });

  if (monthlyStandings.length !== 1 || weeklyStandings.length !== 1) {
    throw new Error('League standings did not include the student');
  }

  console.log(JSON.stringify({
    lessons: lessons.length,
    puzzleSolved: puzzle.correct,
    monthlyLeague: monthly.id,
    weeklyLeague: weekly.id,
    standings: { monthly: monthlyStandings.length, weekly: weeklyStandings.length },
  }));
}

main().catch((error) => {
  console.error(error.stack || error.message);
  process.exitCode = 1;
});
