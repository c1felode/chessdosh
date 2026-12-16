const { roundRobin, swissPairing } = require('../dist/tournaments/tournaments.service');

function assert(condition, message) {
  if (!condition) throw new Error(message);
}

function verify(ids) {
  const rounds = roundRobin(ids);
  const expectedRounds = ids.length % 2 === 0 ? ids.length - 1 : ids.length;
  assert(rounds.length === expectedRounds, `Wrong round count for ${ids.length} entrants`);

  const pairs = new Set();
  for (const round of rounds) {
    const used = new Set();
    for (const pair of round) {
      const [a, b] = pair;
      assert(!used.has(a) && !used.has(b), 'Entrant appears twice in a round');
      used.add(a);
      used.add(b);
      const key = [a, b].sort().join('|');
      assert(!pairs.has(key), `Repeated pairing: ${key}`);
      pairs.add(key);
    }
  }

  const expectedPairs = (ids.length * (ids.length - 1)) / 2;
  assert(pairs.size === expectedPairs, `Wrong pair count for ${ids.length} entrants`);
}

verify(['a', 'b', 'c', 'd']);
verify(['a', 'b', 'c', 'd', 'e']);
verify(['a', 'b', 'c', 'd', 'e', 'f']);

const swiss = swissPairing(
  ['a', 'b', 'c', 'd'],
  new Map([['a', 2], ['b', 1], ['c', 1], ['d', 0]]),
  new Set(),
);
assert(swiss.length === 2, 'Swiss pairing did not produce every two-player pair');
assert(new Set(swiss.flat()).size === 4, 'Swiss pairing did not cover all entrants');

console.log('Tournament pairing verification passed');
