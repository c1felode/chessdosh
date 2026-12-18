import { Injectable } from '@nestjs/common';
import { DatabaseService } from '../database.service';
import { Category, GameResult, Prisma } from '../generated/prisma/client';
import type { CompletedGame, GameSnapshot, RatingChanges, Result } from './game-room';
import { nameGame } from './openings';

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
  constructor(private readonly database: DatabaseService) { }

  async save(game: CompletedGame): Promise<RatingChanges | null> {
    const { id, players, control } = game;
    const whiteId = players.w.id;
    const blackId = players.b.id;
    const db = this.database.client;

    return db.$transaction(async (tx) => {
      const existing = await tx.game.findUnique({ where: { id }, select: ratingColumns });
      if (existing) {
        await tx.gameSaveOutbox.deleteMany({ where: { gameId: id } });
        return changesFromRow(existing);
      }

      const ratings = control.category === Category.CLASSICAL ? null : await this.updateRatings(tx, game);
      await tx.game.create({
        data: {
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
          openingTitle: game.opening.title,
          openingEco: game.opening.eco,
          openingIsGambit: game.opening.isGambit,
          gambitName: game.opening.gambitName,
          tournamentId: game.tournamentId,
          round: game.round,
          whiteClockMs: game.clocks.w,
          blackClockMs: game.clocks.b,
          whiteRatingBefore: ratings?.w.before,
          whiteRatingAfter: ratings?.w.after,
          blackRatingBefore: ratings?.b.before,
          blackRatingAfter: ratings?.b.after,
          createdAt: new Date(game.createdAt),
          endedAt: new Date(game.endedAt),
        }
      });
      if (game.opening.isGambit && game.opening.gambitName) {
        for (const playerId of [whiteId, blackId]) {
          await tx.gambitSeen.upsert({
            where: { userId_gambit: { userId: playerId, gambit: game.opening.gambitName } },
            update: { count: { increment: 1 } },
            create: { userId: playerId, gambit: game.opening.gambitName, count: 1 },
          });
        }
      }
      await this.applyLeagueResult(tx, game);
      if (game.tournamentId) await this.applyTournamentResult(tx, game);
      await tx.gameSaveOutbox.deleteMany({ where: { gameId: id } });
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
    const opening = game.openingTitle
      ? { title: game.openingTitle, eco: game.openingEco, isGambit: game.openingIsGambit, gambitName: game.gambitName }
      : nameGame(game.moves);
    const ratings = await this.database.client.rating.findMany({
      where: { userId: { in: [game.whiteId, game.blackId] }, category: game.category as (typeof ratedCategories)[number] },
      select: { userId: true, value: true },
    });
    const state: GameSnapshot = {
      id: game.id,
      status: 'FINISHED',
      players: { w: game.white, b: game.black },
      ratings: {
        w: ratings.find((rating) => rating.userId === game.whiteId)?.value ?? null,
        b: ratings.find((rating) => rating.userId === game.blackId)?.value ?? null,
      },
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
      opening,
      tournamentId: game.tournamentId,
      round: game.round,
      result: resultFromDb[game.result],
      termination: game.termination,
      createdAt: game.createdAt.getTime(),
      endedAt: game.endedAt.getTime(),
    };
    return { state, pgn: game.pgn };
  }

  async queueSave(game: CompletedGame, error: unknown): Promise<void> {
    const payload = JSON.parse(JSON.stringify(game)) as Prisma.InputJsonValue;
    await this.database.client.gameSaveOutbox.upsert({
      where: { gameId: game.id },
      update: {
        payload,
        attempts: { increment: 1 },
        nextAttemptAt: new Date(Date.now() + 10_000),
        lastError: error instanceof Error ? error.message.slice(0, 1000) : 'Game save failed.',
      },
      create: {
        gameId: game.id,
        payload,
        attempts: 1,
        nextAttemptAt: new Date(Date.now() + 10_000),
        lastError: error instanceof Error ? error.message.slice(0, 1000) : 'Game save failed.',
      },
    });
  }

  async retryQueuedSaves(): Promise<number> {
    const rows = await this.database.client.gameSaveOutbox.findMany({
      where: { nextAttemptAt: { lte: new Date() } },
      orderBy: { nextAttemptAt: 'asc' },
      take: 25,
    });
    let retried = 0;
    for (const row of rows) {
      try {
        const game = row.payload as unknown as CompletedGame;
        await this.save(game);
        retried += 1;
      } catch (error) {
        await this.database.client.gameSaveOutbox.updateMany({
          where: { gameId: row.gameId },
          data: {
            attempts: { increment: 1 },
            nextAttemptAt: new Date(Date.now() + 10_000),
            lastError: error instanceof Error ? error.message.slice(0, 1000) : 'Game save failed.',
          },
        });
      }
    }
    return retried;
  }

  private async applyLeagueResult(tx: Prisma.TransactionClient, game: CompletedGame): Promise<void> {
    const now = new Date();
    const standings = await tx.leagueStanding.findMany({
      where: {
        userId: { in: [game.players.w.id, game.players.b.id] },
        league: { status: 'ACTIVE', startsAt: { lte: now }, endsAt: { gte: now } },
      },
      include: { league: { select: { id: true, kind: true, classId: true } } },
    });

    for (const standing of standings) {
      if (standing.league.classId) {
        const member = await tx.classMember.findUnique({
          where: {
            classId_userId: {
              classId: standing.league.classId,
              userId: standing.userId,
            },
          },
          select: { userId: true },
        });
        if (!member) continue;
      }

      const isWhite = standing.userId === game.players.w.id;
      const score = game.result === '1/2-1/2'
        ? 0.5
        : (isWhite && game.result === '1-0') || (!isWhite && game.result === '0-1')
          ? 1
          : 0;
      await tx.leagueStanding.update({
        where: { leagueId_userId: { leagueId: standing.league.id, userId: standing.userId } },
        data: {
          points: { increment: score },
          wins: score === 1 ? { increment: 1 } : undefined,
          draws: score === 0.5 ? { increment: 1 } : undefined,
          losses: score === 0 ? { increment: 1 } : undefined,
        },
      });
    }
  }

  private async applyTournamentResult(tx: Prisma.TransactionClient, game: CompletedGame): Promise<void> {
    if (!game.tournamentId) return;
    const tournament = await tx.tournament.findUnique({
      where: { id: game.tournamentId },
      select: { format: true },
    });
    const arena = tournament?.format === 'ARENA';
    await tx.tournamentPairing.updateMany({
      where: { tournamentId: game.tournamentId, gameId: game.id, resultApplied: false },
      data: { resultApplied: true },
    });

    const pairings = await tx.tournamentPairing.findMany({
      where: { tournamentId: game.tournamentId, resultApplied: true },
      select: { gameId: true, whiteId: true, blackId: true },
    });
    const gameIds = pairings.map(({ gameId }) => gameId).filter((id): id is string => !!id);
    const games = await tx.game.findMany({
      where: { id: { in: gameIds } },
      select: { id: true, result: true },
    });
    const results = new Map(games.map((row) => [row.id, row.result]));
    const points = new Map<string, number>();

    for (const pairing of pairings) {
      points.set(pairing.whiteId, points.get(pairing.whiteId) ?? 0);

      // BYE pairing (no black opponent) -> white gets a free win
      if (!pairing.blackId) {
        points.set(pairing.whiteId, (points.get(pairing.whiteId) ?? 0) + (arena ? 2 : 1));
        continue;
      }

      const blackId = pairing.blackId;
      points.set(blackId, points.get(blackId) ?? 0);
      const result = pairing.gameId ? results.get(pairing.gameId) : undefined;
      if (result === GameResult.WHITE_WIN) {
        points.set(pairing.whiteId, (points.get(pairing.whiteId) ?? 0) + (arena ? 2 : 1));
      } else if (result === GameResult.BLACK_WIN) {
        points.set(blackId, (points.get(blackId) ?? 0) + (arena ? 2 : 1));
      } else if (result === GameResult.DRAW) {
        points.set(pairing.whiteId, (points.get(pairing.whiteId) ?? 0) + (arena ? 1 : 0.5));
        points.set(blackId, (points.get(blackId) ?? 0) + (arena ? 1 : 0.5));
      }
    }

    const participants = await tx.participant.findMany({
      where: { tournamentId: game.tournamentId },
      select: { userId: true },
    });
    for (const participant of participants) {
      const opponentIds = pairings
        .filter((pairing) => pairing.whiteId === participant.userId || pairing.blackId === participant.userId)
        .map((pairing) => (pairing.whiteId === participant.userId ? pairing.blackId : pairing.whiteId))
        .filter((id): id is string => id !== null);
      const buchholz = opponentIds.reduce((sum, opponentId) => sum + (points.get(opponentId) ?? 0), 0);
      await tx.participant.update({
        where: { tournamentId_userId: { tournamentId: game.tournamentId!, userId: participant.userId } },
        data: { points: points.get(participant.userId) ?? 0, buchholz },
      });
    }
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
