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

export function updateOpening(current: Opening, fen: string): Opening {
  const hit = positions[epd(fen)];
  if (!hit || (current.isGambit && !hit.isGambit)) return current;
  return { title: hit.name, eco: hit.eco, isGambit: hit.isGambit, gambitName: hit.isGambit ? hit.name : null };
}

export function nameGame(moves: string[]): Opening {
  const chess = new Chess();
  let opening: Opening = { title: 'Free game', eco: null, isGambit: false, gambitName: null };

  for (const san of moves.slice(0, 30)) {
    try {
      chess.move(san);
    } catch {
      break;
    }
    opening = updateOpening(opening, chess.fen());
  }

  return opening;
}
