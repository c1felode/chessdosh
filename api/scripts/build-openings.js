const fs = require('node:fs');
const path = require('node:path');
const { Chess } = require('chess.js');

const revision = '48a8c0e733facfdc9a3723fe882e51ec28014074';
const base = `https://raw.githubusercontent.com/lichess-org/chess-openings/${revision}`;
const files = ['a', 'b', 'c', 'd', 'e'];
const epd = (fen) => fen.split(' ').slice(0, 4).join(' ');
const out = {};

async function main() {
  for (const file of files) {
    const response = await fetch(`${base}/${file}.tsv`);
    if (!response.ok) throw new Error(`Could not download ${file}.tsv: ${response.status}`);
    const lines = (await response.text()).replace(/^\uFEFF/, '').trim().split(/\r?\n/);
    for (const line of lines.slice(1)) {
      const [eco, name, pgn] = line.split('\t');
      if (!eco || !name || !pgn) continue;
      const chess = new Chess();
      try {
        chess.loadPgn(pgn);
      } catch {
        continue;
      }
      out[epd(chess.fen())] = { eco, name, isGambit: name.includes('Gambit') };
    }
  }

  const outPath = path.join(__dirname, '..', 'src', 'games', 'opening-positions.json');
  fs.writeFileSync(outPath, `${JSON.stringify(out, null, 2)}\n`);
  fs.writeFileSync(
    path.join(__dirname, '..', 'src', 'games', 'openings.meta.json'),
    `${JSON.stringify({
      source: 'lichess-org/chess-openings',
      revision,
      license: 'CC0 Public Domain Dedication',
      chessJsVersion: '1.4.0',
      positionKey: 'first four FEN fields',
      generatedAt: new Date().toISOString(),
    }, null, 2)}\n`,
  );
  console.log(`Built ${Object.keys(out).length} positions`);
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
