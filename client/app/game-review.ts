import { Chess, type Color, type Move } from "chess.js";
import { StockfishEngine } from "./stockfish";

export type ReviewPly = Pick<Move, "before" | "after" | "color" | "from" | "to" | "promotion" | "san" | "flags">;
export type MoveGrade = "brilliant" | "theory" | "good" | "inaccuracy" | "mistake" | "blunder";
export type ReviewedMove = ReviewPly & { grade: MoveGrade; centipawnLoss: number | null; bestSan: string | null };
export type ReviewSummary = {
  moves: ReviewedMove[];
  counts: Record<Color, Record<MoveGrade, number>>;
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

export function preserveGame(game: Chess, plies?: number): Chess {
  const next = new Chess();
  next.loadPgn(game.pgn());
  if (plies !== undefined && plies < next.history().length) {
    const moves = next.history().slice(0, Math.max(0, plies));
    next.reset();
    for (const move of moves) next.move(move);
  }
  return next;
}

export function explainMove(move: Move): string {
  if (move.san.endsWith("#")) return `${move.san} — mat. Raqib shohini qutqara olmaydi.`;
  if (move.promotion) return `${move.san} — piyoda oxirgi qatorga yetib, yangi donaga aylandi.`;
  if (move.isKingsideCastle() || move.isQueensideCastle()) return `${move.san} — rokirovka. Shoh va rux bir yurishda joy almashdi.`;
  if (move.san.endsWith("+")) return `${move.san} — shoh. Raqib avval shohini himoya qilishi kerak.`;
  if (move.isCapture()) return `${move.san} — raqib donasi olindi. Javob zarbasi bor-yo‘qligini tekshiring.`;
  return `${move.san} — dona ${move.from} dan ${move.to} ga o‘tdi. Keyingi yurishda uning himoyasini tekshiring.`;
}

function uci(move: ReviewPly) {
  return `${move.from}${move.to}${move.promotion ?? ""}`;
}

function gradeMove(loss: number): MoveGrade {
  if (loss >= 200) return "blunder";
  if (loss <= 50) return "good";
  if (loss <= 100) return "inaccuracy";
  return "mistake";
}

const emptyCounts = (): ReviewSummary["counts"]["w"] => ({
  brilliant: 0, theory: 0, good: 0, inaccuracy: 0, mistake: 0, blunder: 0,
});

export async function reviewGame(
  moves: ReviewPly[],
  onProgress?: (complete: number, total: number) => void,
  signal?: AbortSignal,
): Promise<ReviewSummary> {
  const engine = new StockfishEngine();
  const reviewed: ReviewedMove[] = [];
  const counts = { w: emptyCounts(), b: emptyCounts() };
  const positions = new Map<string, Awaited<ReturnType<StockfishEngine["search"]>>>();
  async function evaluate(fen: string) {
    const cached = positions.get(fen);
    if (cached) return cached;
    const chess = new Chess(fen);
    const result = chess.isGameOver()
      ? { score: chess.isCheckmate() ? -100_000 : 0, bestMove: null }
      : await engine.search(fen, "go depth 8");
    positions.set(fen, result);
    return result;
  }
  const stop = () => engine.terminate();
  signal?.addEventListener("abort", stop, { once: true });
  try {
    if (signal?.aborted) throw new DOMException("Review cancelled", "AbortError");
    await engine.initialize();
    for (const [index, move] of moves.entries()) {
      if (signal?.aborted) throw new DOMException("Review cancelled", "AbortError");
      const best = await evaluate(move.before);
      const played = await evaluate(move.after);
      if (best.score === null || played.score === null) throw new Error("Stockfish pozitsiyani baholay olmadi.");
      const loss = best.bestMove === uci(move) ? 0 : Math.max(0, best.score + played.score);
      const grade = gradeMove(loss);
      const bestSan = best.bestMove ? new Chess(move.before).move(best.bestMove).san : null;
      reviewed.push({ ...move, grade, centipawnLoss: loss, bestSan });
      counts[move.color][grade] += 1;
      onProgress?.(index + 1, moves.length);
    }
  } finally {
    signal?.removeEventListener("abort", stop);
    engine.terminate();
  }
  return { moves: reviewed, counts };
}
