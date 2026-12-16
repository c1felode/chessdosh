import { Injectable } from '@nestjs/common';
import { DatabaseService } from '../database.service';
import { Category, GameResult, Prisma } from '../generated/prisma/client';
import type { CompletedGame, GameSnapshot, RatingChanges, Result } from './game-room';

export const ratedCategories = [Category.BULLET, Category.BLITZ, Category.RAPID] as const;
export const startingRating = 800;

const resultToDb = {
  '1-0': GameResult.WHITE_WIN,
  '0-1': GameResult.BLACK_WIN,
  '1/2-1/2': GameResult.DRAW,
} satisfies Record<Result, GameResult>;

const resultFromDb = {
  WHITE_WIN: '1-0',
  BLACK_WIN: '0-1',
  DRAW: '1/2-1/2',
} as const satisfies Record<GameResult, Result>;

const ratingColumns = {
  whiteRatingBefore: true,
  whiteRatingAfter: true,
  blackRatingBefore: true,
  blackRatingAfter: true,
} satisfies Prisma.GameSelect;

function changesFromRow(game: Prisma.GameGetPayload<{ select: typeof ratingColumns }>): RatingChanges | null {
  const { whiteRatingBefore, whiteRatingAfter, blackRatingBefore, blackRatingAfter } = game;
  if (whiteRatingBefore === null || whiteRatingAfter === null || blackRatingBefore === null || blackRatingAfter === null) return null;
  return { w: { before: whiteRatingBefore, after: whiteRatingAfter }, b: { before: blackRatingBefore, after: blackRatingAfter } };
}

function elo(before: number, opponent: number, score: number): number {
  const expected = 1 / (1 + 10 ** ((opponent - before) / 400));
  return Math.round(before + 32 * (score - expected));
}

@Injectable()
export class GameResultsService {
  constructor(private readonly database: DatabaseService) {}

  async save(game: CompletedGame): Promise<RatingChanges | null> {
    const { id, players, control } = game;
    const whiteId = players.w.id;
    const blackId = players.b.id;
    const db = this.database.client;

    return db.$transaction(async (tx) => {
      const existing = await tx.game.findUnique({ where: { id }, select: ratingColumns });
      if (existing) return changesFromRow(existing);

      const ratings = control.category === Category.CLASSICAL ? null : await this.updateRatings(tx, game);
      await tx.game.create({ data: {
        id, whiteId, blackId,
        category: control.category,
        baseSeconds: control.base,
        incSeconds: control.inc,
        result: resultToDb[game.result],
        termination: game.termination,
        fen: game.fen,
        pgn: game.pgn,
        moves: game.moves,
        lastFrom: game.lastMove?.from,
        lastTo: game.lastMove?.to,
        lastPromotion: game.lastMove?.promotion,
        whiteClockMs: game.clocks.w,
        blackClockMs: game.clocks.b,
        whiteRatingBefore: ratings?.w.before,
        whiteRatingAfter: ratings?.w.after,
        blackRatingBefore: ratings?.b.before,
        blackRatingAfter: ratings?.b.after,
        createdAt: new Date(game.createdAt),
        endedAt: new Date(game.endedAt),
      } });
      return ratings;
    }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable, maxWait: 3000, timeout: 6000 });
  }

  async find(id: string, userId: string): Promise<{ state: GameSnapshot; pgn: string } | null> {
    const player = { select: { id: true, username: true } } satisfies Prisma.UserDefaultArgs;
    const game = await this.database.client.game.findFirst({
      where: { id, OR: [{ whiteId: userId }, { blackId: userId }] },
      include: { white: player, black: player },
    });
    if (!game) return null;

    const san = game.moves.at(-1);
    const lastMove = game.lastFrom && game.lastTo && san
      ? { from: game.lastFrom, to: game.lastTo, san, promotion: game.lastPromotion ?? undefined }
      : null;
    const state: GameSnapshot = {
      id: game.id,
      status: 'FINISHED',
      players: { w: game.white, b: game.black },
      control: { base: game.baseSeconds, inc: game.incSeconds, category: game.category },
      fen: game.fen,
      turn: game.fen.split(' ')[1] === 'b' ? 'b' : 'w',
      clocks: { w: game.whiteClockMs, b: game.blackClockMs },
      clockRunning: false,
      serverTime: Date.now(),
      moves: game.moves,
      lastMove,
      drawOfferedBy: null,
      rematchOfferedBy: null,
      rematchId: null,
      saveStatus: 'saved',
      ratingChanges: changesFromRow(game),
      result: resultFromDb[game.result],
      termination: game.termination,
      createdAt: game.createdAt.getTime(),
      endedAt: game.endedAt.getTime(),
    };
    return { state, pgn: game.pgn };
  }

  private async updateRatings(tx: Prisma.TransactionClient, game: CompletedGame): Promise<RatingChanges> {
    const { category } = game.control;
    const whiteId = game.players.w.id;
    const blackId = game.players.b.id;
    const ids = [whiteId, blackId].sort();
    await tx.rating.createMany({ data: ids.map((userId) => ({ userId, category })), skipDuplicates: true });
    const rows = await tx.rating.findMany({ where: { category, userId: { in: ids } } });
    const white = rows.find(({ userId }) => userId === whiteId);
    const black = rows.find(({ userId }) => userId === blackId);
    if (!white || !black) throw new Error('Could not load both players’ ratings.');

    const whiteScore = game.result === '1-0' ? 1 : game.result === '0-1' ? 0 : 0.5;
    const changes = {
      w: { before: white.value, after: elo(white.value, black.value, whiteScore) },
      b: { before: black.value, after: elo(black.value, white.value, 1 - whiteScore) },
    };
    for (const userId of ids) {
      const value = userId === whiteId ? changes.w.after : changes.b.after;
      await tx.rating.update({ where: { userId_category: { userId, category } }, data: { value, games: { increment: 1 } } });
    }
    return changes;
  }
}
