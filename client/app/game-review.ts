import { Chess, type Color, type Move } from "chess.js";
import { StockfishEngine } from "./stockfish";

export type ReviewPly = Pick<Move, "before" | "after" | "color" | "from" | "to" | "promotion" | "san" | "flags">;
export type MoveGrade = "brilliant" | "theory" | "good" | "inaccuracy" | "mistake" | "blunder";
export type ReviewedMove = ReviewPly & { grade: MoveGrade; centipawnLoss: number | null };
export type ReviewSummary = {
  moves: ReviewedMove[];
  counts: Record<MoveGrade, number>;
};

export function parsePgn(pgn: string): ReviewPly[] {
  const chess = new Chess();
  chess.loadPgn(pgn);
  return chess.history({ verbose: true }).map(({ before, after, color, from, to, promotion, san, flags }) => ({
    before, after, color, from, to, promotion, san, flags,
  }));
}

export function pgnFromMoves(moves: string[], result: string): string {
  const chess = new Chess();
  for (const move of moves) chess.move(move);
  chess.setHeader("Result", result);
  return chess.pgn();
}

function uci(move: ReviewPly) {
  return `${move.from}${move.to}${move.promotion ?? ""}`;
}

function gradeMove(index: number, move: ReviewPly, bestMove: string | null, loss: number | null): MoveGrade {
  if (loss === null) return "mistake";
  if (loss >= 200) return "blunder";
  const isBest = bestMove === uci(move) && loss <= 8;
  if (isBest && (move.san.includes("+") || move.san.includes("#")) && loss <= 3) return "brilliant";
  if (index < 10 && isBest) return "theory";
  if (loss <= 50) return "good";
  if (loss <= 100) return "inaccuracy";
  return "mistake";
}

const emptyCounts = (): ReviewSummary["counts"] => ({
  brilliant: 0, theory: 0, good: 0, inaccuracy: 0, mistake: 0, blunder: 0,
});

export async function reviewGame(
  moves: ReviewPly[],
  reviewedColor: Color,
  onProgress?: (complete: number, total: number) => void,
  signal?: AbortSignal,
): Promise<ReviewSummary> {
  const selected = moves.filter((move) => move.color === reviewedColor);
  const engine = new StockfishEngine();
  const reviewed: ReviewedMove[] = [];
  const counts = emptyCounts();
  const stop = () => engine.terminate();
  signal?.addEventListener("abort", stop, { once: true });
  try {
    if (signal?.aborted) throw new DOMException("Review cancelled", "AbortError");
    await engine.initialize();
    for (const [index, move] of selected.entries()) {
      if (signal?.aborted) throw new DOMException("Review cancelled", "AbortError");
      const best = await engine.search(move.before, "go depth 8");
      const played = await engine.search(move.after, "go depth 8");
      const loss = best.score === null || played.score === null
        ? null
        : Math.max(0, best.score + played.score);
      const grade = gradeMove(index, move, best.bestMove, loss);
      reviewed.push({ ...move, grade, centipawnLoss: loss });
      counts[grade] += 1;
      onProgress?.(index + 1, selected.length);
    }
  } finally {
    signal?.removeEventListener("abort", stop);
    engine.terminate();
  }
  return { moves: reviewed, counts };
}
