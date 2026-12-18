import { BadRequestException, ConflictException, ForbiddenException } from '@nestjs/common';
import { Chess } from 'chess.js';
import type { Color, Move, Square } from 'chess.js';
import type { MoveInput, TimeControl } from './game-input';
import { nameGame, updateOpening } from './openings';
import type { Opening } from './openings';

export interface Player {
  id: string;
  username: string;
}

type Status = 'WAITING' | 'ACTIVE' | 'FINISHED';
export type Result = '1-0' | '0-1' | '1/2-1/2';
type PlayedTermination = 'checkmate' | 'stalemate' | 'draw' | 'agreement' | 'timeout' | 'resign';
type Termination = PlayedTermination | 'cancelled' | 'expired';
type SaveStatus = 'pending' | 'saved' | 'failed';
type LastMove = { from: string; to: string; san: string; promotion?: string };
export type RatingChanges = Record<Color, { before: number; after: number }>;

export const waitingRoomLifetimeMs = 15 * 60_000;
export const finishedRoomLifetimeMs = 60 * 60_000;

function opposite(color: Color): Color {
  return color === 'w' ? 'b' : 'w';
}

function winFor(color: Color): Result {
  return color === 'w' ? '1-0' : '0-1';
}

export class GameRoom {
  readonly createdAt = Date.now();
  private readonly chess = new Chess();
  private readonly moves: string[] = [];
  private opening = nameGame([]);
  private readonly clocks: Record<Color, number>;
  private black: Player | null = null;
  private lastMove: LastMove | null = null;
  private drawOfferedBy: Color | null = null;
  rematchOfferedBy: Color | null = null;
  rematchId: string | null = null;
  saveStatus: SaveStatus | null = null;
  ratingChanges: RatingChanges | null = null;
  private turnStartedAt = 0;
  private expiresAt: number;
  private outcome: { result: Result | null; termination: Termination; endedAt: number } | null = null;

  constructor(
    readonly id: string,
    readonly white: Player,
    readonly control: TimeControl,
    now: number,
    readonly tournamentId: string | null = null,
    readonly round: number | null = null,
  ) {
    this.clocks = { w: control.base * 1000, b: control.base * 1000 };
    this.expiresAt = now + waitingRoomLifetimeMs;
  }

  get status(): Status {
    if (this.outcome) return 'FINISHED';
    return this.black ? 'ACTIVE' : 'WAITING';
  }

  get players(): Player[] {
    return this.black ? [this.white, this.black] : [this.white];
  }

  colorOf(userId: string): Color | null {
    if (this.white.id === userId) return 'w';
    if (this.black?.id === userId) return 'b';
    return null;
  }

  start(player: Player, now: number): void {
    if (this.status !== 'WAITING' || player.id === this.white.id) {
      throw new ConflictException('The room cannot accept another player.');
    }
    this.black = player;
    this.turnStartedAt = now;
  }

  millisecondsToDeadline(now: number): number {
    return this.status === 'ACTIVE' ? this.remaining(this.chess.turn(), now) : this.expiresAt - now;
  }

  expire(now: number): boolean {
    if (this.millisecondsToDeadline(now) > 0 || this.status === 'FINISHED') return false;
    if (this.status === 'WAITING') {
      this.finish(null, 'expired', now);
    } else {
      const winner = opposite(this.chess.turn());
      const result = this.chess.board().flat().some((piece) => piece?.color === winner && piece.type !== 'k')
        ? winFor(winner)
        : '1/2-1/2';
      this.finish(result, 'timeout', now);
    }
    return true;
  }

  move(color: Color, { from, to, promotion }: MoveInput, now: number): void {
    this.requireActive();
    if (this.chess.turn() !== color) throw new ConflictException('It is not your turn.');
    if (promotion && (this.chess.get(from as Square)?.type !== 'p' || to[1] !== (color === 'w' ? '8' : '1'))) {
      throw new BadRequestException('Illegal promotion.');
    }
    const remaining = this.remaining(color, now);
    let move: Move;
    try {
      move = this.chess.move({ from, to, promotion });
    } catch {
      throw new BadRequestException('Illegal move.');
    }

    this.clocks[color] = remaining + this.control.inc * 1000;
    this.turnStartedAt = now;
    this.lastMove = { from: move.from, to: move.to, san: move.san, promotion: move.promotion };
    this.moves.push(move.san);
    if (this.moves.length <= 30) this.opening = updateOpening(this.opening, this.chess.fen());
    if (this.drawOfferedBy === opposite(color)) this.drawOfferedBy = null;

    if (this.chess.isCheckmate()) this.finish(winFor(color), 'checkmate', now);
    else if (this.chess.isStalemate()) this.finish('1/2-1/2', 'stalemate', now);
    else if (this.chess.isDraw()) this.finish('1/2-1/2', 'draw', now);
  }

  resign(color: Color, now: number): void {
    if (this.status === 'WAITING') {
      this.finish(null, 'cancelled', now);
    } else {
      this.requireActive();
      this.finish(winFor(opposite(color)), 'resign', now);
    }
  }

  offerDraw(color: Color): void {
    this.requireActive();
    if (this.drawOfferedBy === opposite(color)) {
      throw new ConflictException('Your opponent already offered a draw.');
    }
    this.drawOfferedBy = color;
  }

  acceptDraw(color: Color, now: number): void {
    this.requireActive();
    if (this.drawOfferedBy !== opposite(color)) {
      throw new ForbiddenException('There is no draw offer from your opponent.');
    }
    this.finish('1/2-1/2', 'agreement', now);
  }
  declineDraw(color: Color): void {
    this.requireActive();
    if (this.drawOfferedBy !== opposite(color)) {
      throw new ForbiddenException('There is no draw offer from your opponent.');
    }
    this.drawOfferedBy = null;
  }

  completedGame(now: number): CompletedGame | null {
    const outcome = this.outcome;
    if (!outcome?.result || !this.black || outcome.termination === 'cancelled' || outcome.termination === 'expired') return null;
    return {
      ...this.snapshot(now),
      players: { w: this.white, b: this.black },
      result: outcome.result,
      termination: outcome.termination,
      endedAt: outcome.endedAt,
      pgn: this.chess.pgn(),
    };
  }

  snapshot(now: number): {
    id: string; status: Status; players: { w: Player; b: Player | null }; ratings: { w: number | null; b: number | null };
    control: TimeControl; fen: string; turn: Color; clocks: Record<Color, number>; clockRunning: boolean; serverTime: number;
    moves: string[]; lastMove: LastMove | null; drawOfferedBy: Color | null; rematchOfferedBy: Color | null;
    rematchId: string | null; saveStatus: SaveStatus | null; ratingChanges: RatingChanges | null; opening: Opening;
    tournamentId: string | null; round: number | null; result: Result | null; termination: Termination | null;
    createdAt: number; endedAt: number | null;
  } {
    return {
      id: this.id,
      status: this.status,
      players: { w: this.white, b: this.black },
      ratings: { w: null, b: null },
      control: this.control,
      fen: this.chess.fen(),
      turn: this.chess.turn(),
      clocks: { w: Math.max(0, Math.ceil(this.remaining('w', now))), b: Math.max(0, Math.ceil(this.remaining('b', now))) },
      clockRunning: this.status === 'ACTIVE',
      serverTime: Date.now(),
      moves: [...this.moves],
      lastMove: this.lastMove,
      drawOfferedBy: this.drawOfferedBy,
      rematchOfferedBy: this.rematchOfferedBy,
      rematchId: this.rematchId,
      saveStatus: this.saveStatus,
      ratingChanges: this.ratingChanges,
      opening: { ...this.opening },
      tournamentId: this.tournamentId,
      round: this.round,
      result: this.outcome?.result ?? null,
      termination: this.outcome?.termination ?? null,
      createdAt: this.createdAt,
      endedAt: this.outcome?.endedAt ?? null,
    };
  }

  private remaining(color: Color, now: number): number {
    return this.status === 'ACTIVE' && this.chess.turn() === color
      ? this.clocks[color] - (now - this.turnStartedAt)
      : this.clocks[color];
  }

  private requireActive(): void {
    if (this.status !== 'ACTIVE') throw new ConflictException('The game is not active.');
  }

  private finish(result: Result | null, termination: Termination, now: number): void {
    const turn = this.chess.turn();
    this.clocks[turn] = Math.max(0, this.remaining(turn, now));
    this.drawOfferedBy = null;
    this.outcome = { result, termination, endedAt: Date.now() };
    this.expiresAt = now + finishedRoomLifetimeMs;
    if (result && this.black) {
      this.saveStatus = 'pending';
      this.chess.setHeader('White', this.white.username);
      this.chess.setHeader('Black', this.black.username);
      this.chess.setHeader('Result', result);
    }
  }
}

export type GameSnapshot = ReturnType<GameRoom['snapshot']>;
export type CompletedGame = GameSnapshot & {
  players: { w: Player; b: Player };
  result: Result;
  termination: PlayedTermination;
  endedAt: number;
  pgn: string;
};
