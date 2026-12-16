const { TournamentsService } = require('../dist/tournaments/tournaments.service');

function assert(condition, message) {
  if (!condition) throw new Error(message);
}

async function main() {
  let failGameCreation = true;
  const statusUpdates = [];
  let pair = { id: 'pair-1', gameId: null };

  const tournament = {
    id: 'tournament-1',
    name: 'Retry tournament',
    creatorId: 'teacher',
    classId: 'class-1',
    status: 'OPEN',
    baseSeconds: 300,
    incSeconds: 0,
    category: 'BLITZ',
  };

  const db = {
    tournament: {
      findUnique: async () => tournament,
      update: async ({ data }) => {
        statusUpdates.push(data.status);
        if (data.status) tournament.status = data.status;
        if (data.currentRound) tournament.currentRound = data.currentRound;
        return tournament;
      },
    },
    class: { findFirst: async () => ({ id: 'class-1' }) },
    participant: {
      findMany: async () => [{ userId: 'white' }, { userId: 'black' }],
      createMany: async () => ({ count: 0 }),
    },
    classMember: {
      findUnique: async () => ({ userId: 'student' }),
    },
    tournamentPairing: {
      upsert: async () => pair,
      update: async ({ data }) => { pair = { ...pair, ...data }; return pair; },
      findMany: async () => [],
    },
  };

  const auth = {
    account: async (id) => ({
      id,
      username: id,
      role: id === 'teacher' ? 'TEACHER' : 'STUDENT',
    }),
  };
  const games = {
    findTournamentGameId: () => null,
    startTournamentMatch: () => {
      if (failGameCreation) throw new Error('simulated game creation failure');
      return { id: 'game-1' };
    },
  };

  const service = new TournamentsService({ client: db }, auth, {
    requireOwnedByTeacher: async () => {},
  }, games);

  let firstFailed = false;
  let firstError = null;
  try {
    await service.start('teacher', 'tournament-1');
  } catch (error) {
    firstError = error;
    firstFailed = error.message === 'simulated game creation failure';
  }
  assert(firstFailed, `First start should surface the game creation failure: ${firstError?.message || 'no error'}`);
  assert(tournament.status === 'OPEN', 'Tournament moved to RUNNING after partial failure');
  assert(!statusUpdates.includes('RUNNING'), 'RUNNING was updated before round creation succeeded');

  failGameCreation = false;
  await service.start('teacher', 'tournament-1');
  assert(pair.gameId === 'game-1', 'Retry did not reuse the same pairing');
  assert(statusUpdates.at(-1) === 'RUNNING', 'Successful retry did not enter RUNNING');
  assert(statusUpdates.filter((status) => status === 'RUNNING').length === 1, 'Retry updated RUNNING more than once');

  console.log('Tournament start retry verification passed');
}

main().catch((error) => {
  console.error(error.stack || error.message);
  process.exitCode = 1;
});
