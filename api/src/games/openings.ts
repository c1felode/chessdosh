import { Chess } from 'chess.js';

export type Opening = {
  eco: string | null;
  title: string;
  isGambit: boolean;
  gambitName: string | null;
};

type OpeningPosition = { eco: string; name: string; isGambit: boolean };

const positions = require('./opening-positions.json') as Record<string, OpeningPosition>;

export function epd(fen: string): string {
  return fen.split(' ').slice(0, 4).join(' ');
}

export function nameGame(moves: string[]): Opening {
  const chess = new Chess();
  let deepest: OpeningPosition | null = null;
  let deepestGambit: OpeningPosition | null = null;

  for (const san of moves.slice(0, 30)) {
    try {
      chess.move(san);
    } catch {
      break;
    }
    const hit = positions[epd(chess.fen())];
    if (hit) {
      deepest = hit;
      if (hit.isGambit) deepestGambit = hit;
    }
  }

  const picked = deepestGambit ?? deepest;
  return picked
    ? {
        title: picked.name,
        eco: picked.eco,
        isGambit: !!deepestGambit,
        gambitName: deepestGambit?.name ?? null,
      }
    : { title: 'Free game', eco: null, isGambit: false, gambitName: null };
}
