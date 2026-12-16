const { nameGame } = require('../dist/games/openings');
const { gambitCatalog } = require('../dist/gambits/gambit-catalog');
const { GameRoom } = require('../dist/games/game-room');
const { performance } = require('node:perf_hooks');

function assert(condition, message) {
  if (!condition) throw new Error(message);
}

const standard = nameGame(['e4', 'e5', 'f4']);
const transposed = nameGame(['f4', 'e5', 'e4']);
assert(standard.title === "King's Gambit", 'Standard line did not produce King s Gambit');
assert(standard.eco === 'C30', 'Standard line returned the wrong ECO');
assert(standard.isGambit && standard.gambitName === "King's Gambit", 'Standard line lost gambit metadata');
assert(JSON.stringify(standard) === JSON.stringify(transposed), 'Transposed King s Gambit position did not match');

const kingsGambit = gambitCatalog.find((entry) => entry.slug === 'kings-gambit');
assert(kingsGambit, 'King s Gambit catalog entry missing');
assert(kingsGambit.san.join(' ') === 'e4 e5 f4', 'King s Gambit SAN preview is incorrect');
assert(kingsGambit.positions.length === 4, 'King s Gambit preview positions are incomplete');

const now = performance.now();
const room = new GameRoom(
  '00000000-0000-4000-8000-000000000001',
  { id: 'white', username: 'white' },
  { base: 300, inc: 0, category: 'BLITZ' },
  now,
);
room.start({ id: 'black', username: 'black' }, now);
room.move('w', { from: 'e2', to: 'e4' }, now);
room.move('b', { from: 'e7', to: 'e5' }, now);
room.move('w', { from: 'f2', to: 'f4' }, now);

const live = room.snapshot(performance.now());
assert(live.opening.title === "King's Gambit", 'Live snapshot lost King s Gambit');
room.resign('b', performance.now());
const completed = room.completedGame(performance.now());
assert(completed?.opening.title === "King's Gambit", 'Completed snapshot lost King s Gambit');

const archivedFallback = nameGame(completed.moves);
assert(archivedFallback.title === "King's Gambit", 'Archived fallback could not reconstruct King s Gambit');

console.log('Opening verification passed');
