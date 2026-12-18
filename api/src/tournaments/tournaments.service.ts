import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  Logger,
  NotFoundException,
  OnModuleDestroy,
  OnModuleInit,
} from '@nestjs/common';
import { z } from 'zod';
import { AuthService } from '../auth/auth.service';
import { ClassesService } from '../classes/classes.service';
import { DatabaseService } from '../database.service';
import { GameResult, Role, TournamentFormat, TournamentStatus } from '../generated/prisma/client';
import { type TimeControl } from '../games/game-input';
import { GamesService } from '../games/games.service';
import type { createTournamentInput } from './tournament-input';

type CreateInput = z.output<typeof createTournamentInput> & {
  classId?: string | null;
  maxParticipants?: number;
  bestOf?: number;
};

function resolveCategory(base: number, inc: number): TimeControl['category'] {
  const total = base + inc * 40;
  if (total < 180) return 'BULLET';
  if (total < 600) return 'BLITZ';
  if (total < 1800) return 'RAPID';
  return 'CLASSICAL';
}

export function roundRobin(ids: string[]): Array<Array<[string, string]>> {
  const players: Array<string | null> = ids.length % 2 === 0 ? [...ids] : [...ids, null];
  const rounds: Array<Array<[string, string]>> = [];
  for (let round = 0; round < players.length - 1; round += 1) {
    const pairs: Array<[string, string]> = [];
    for (let index = 0; index < players.length / 2; index += 1) {
      const first = players[index];
      const second = players[players.length - 1 - index];
      if (!first || !second) continue;
      pairs.push(round % 2 === 1 ? [second, first] : [first, second]);
    }
    rounds.push(pairs);
    players.splice(1, 0, players.pop()!);
  }
  return rounds;
}

export function swissPairing(
  ids: string[],
  points: Map<string, number>,
  previousPairs: Set<string>,
): Array<[string, string]> {
  const sorted = [...ids].sort((a, b) => (points.get(b) ?? 0) - (points.get(a) ?? 0) || a.localeCompare(b));
  const pairs: Array<[string, string]> = [];
  while (sorted.length > 0) {
    const first = sorted.shift()!;
    let partnerIndex = sorted.findIndex((candidate) => !previousPairs.has([first, candidate].sort().join('|')));
    if (partnerIndex < 0) partnerIndex = 0;
    if (partnerIndex < 0 || sorted.length === 0) continue;
    const partner = sorted.splice(partnerIndex, 1)[0];
    pairs.push([first, partner]);
  }
  return pairs;
}

@Injectable()
export class TournamentsService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(TournamentsService.name);
  private unsubscribeGames?: () => void;

  constructor(
    private readonly database: DatabaseService,
    private readonly auth: AuthService,
    private readonly classes: ClassesService,
    private readonly games: GamesService,
  ) { }

  onModuleInit() {
    this.unsubscribeGames = this.games.onUpdate((event, state) => {
      if (event !== 'game:over' || !state.tournamentId) return;

      const raw = state.result as string | null | undefined;
      let result: GameResult | null = null;
      if (raw === 'WHITE_WIN' || raw === 'white') result = GameResult.WHITE_WIN;
      else if (raw === 'BLACK_WIN' || raw === 'black') result = GameResult.BLACK_WIN;
      else if (raw === 'DRAW' || raw === 'draw') result = GameResult.DRAW;

      if (!result) return;

      void this.applyGameResult(state.id, result).catch((error) => {
        this.logger.error(`Failed to apply tournament result for game ${state.id}.`, error);
      });
    });
  }

  onModuleDestroy() {
    this.unsubscribeGames?.();
  }

  async applyGameResult(gameId: string, result: GameResult) {
    await this.database.client.$transaction(async (tx) => {
      const pairing = await tx.tournamentPairing.findFirst({
        where: { gameId, resultApplied: false },
      });
      if (!pairing) return;

      const whiteDelta = result === GameResult.WHITE_WIN ? 1 : result === GameResult.DRAW ? 0.5 : 0;
      const blackDelta = result === GameResult.BLACK_WIN ? 1 : result === GameResult.DRAW ? 0.5 : 0;

      const whiteWon = result === GameResult.WHITE_WIN;
      const blackWon = result === GameResult.BLACK_WIN;
      const isDraw = result === GameResult.DRAW;

      await tx.participant.update({
        where: {
          tournamentId_userId: {
            tournamentId: pairing.tournamentId,
            userId: pairing.whiteId,
          },
        },
        data: {
          points: { increment: whiteDelta },
          wins: { increment: whiteWon ? 1 : 0 },
          draws: { increment: isDraw ? 1 : 0 },
          losses: { increment: blackWon ? 1 : 0 },
        },
      });

      if (pairing.blackId) {
        await tx.participant.update({
          where: {
            tournamentId_userId: {
              tournamentId: pairing.tournamentId,
              userId: pairing.blackId,
            },
          },
          data: {
            points: { increment: blackDelta },
            wins: { increment: blackWon ? 1 : 0 },
            draws: { increment: isDraw ? 1 : 0 },
            losses: { increment: whiteWon ? 1 : 0 },
          },
        });
      }

      await tx.tournamentPairing.update({
        where: { id: pairing.id },
        data: {
          whiteWins: { increment: whiteWon ? 1 : 0 },
          blackWins: { increment: blackWon ? 1 : 0 },
          draws: { increment: isDraw ? 1 : 0 },
          winnerId: whiteWon ? pairing.whiteId : blackWon ? pairing.blackId : null,
          resultApplied: true,
        },
      });

      const [participants, appliedPairings] = await Promise.all([
        tx.participant.findMany({
          where: { tournamentId: pairing.tournamentId },
          select: { userId: true, points: true },
        }),
        tx.tournamentPairing.findMany({
          where: { tournamentId: pairing.tournamentId, resultApplied: true },
          select: { whiteId: true, blackId: true },
        }),
      ]);

      const pointsMap = new Map(participants.map((p) => [p.userId, p.points]));
      const buchholzMap = new Map<string, number>();

      for (const p of appliedPairings) {
        if (!p.blackId) continue;
        buchholzMap.set(
          p.whiteId,
          (buchholzMap.get(p.whiteId) ?? 0) + (pointsMap.get(p.blackId) ?? 0),
        );
        buchholzMap.set(
          p.blackId,
          (buchholzMap.get(p.blackId) ?? 0) + (pointsMap.get(p.whiteId) ?? 0),
        );
      }

      for (const participant of participants) {
        await tx.participant.update({
          where: {
            tournamentId_userId: {
              tournamentId: pairing.tournamentId,
              userId: participant.userId,
            },
          },
          data: { buchholz: buchholzMap.get(participant.userId) ?? 0 },
        });
      }
    });
  }

  async create(userId: string, input: CreateInput) {
    await this.requireOwner(userId, input.classId ?? null);
    const category = input.category ?? resolveCategory(input.base, input.inc);

    return this.database.client.tournament.create({
      data: {
        name: input.name,
        creatorId: userId,
        classId: input.classId ?? null,
        format: input.format
          ? TournamentFormat[input.format as keyof typeof TournamentFormat]
          : TournamentFormat.ROUND_ROBIN,
        baseSeconds: input.base,
        incSeconds: input.inc,
        category,
        maxParticipants: input.maxParticipants ?? 16,
        bestOf: input.bestOf ?? 1,
      },
    });
  }

  async list(userId: string) {
    const memberships = await this.database.client.classMember.findMany({
      where: { userId },
      select: { classId: true },
    });
    const classIds = memberships.map(({ classId }) => classId);
    return this.database.client.tournament.findMany({
      where: {
        OR: [
          { creatorId: userId },
          { classId: null },
          ...(classIds.length > 0 ? [{ classId: { in: classIds } }] : []),
        ],
      },
      include: { _count: { select: { participants: true } } },
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      take: 20,
    });
  }

  async get(userId: string, id: string) {
    await this.requireVisible(userId, id);
    return this.database.client.tournament.findUnique({
      where: { id },
      include: { _count: { select: { participants: true } }, pairings: { orderBy: [{ round: 'asc' }, { id: 'asc' }] } },
    });
  }

  async join(userId: string, id: string) {
    const tournament = await this.database.client.tournament.findUnique({
      where: { id },
      include: { _count: { select: { participants: true } } },
    });
    if (!tournament) throw new NotFoundException('Tournament not found.');
    if (tournament.status !== TournamentStatus.OPEN) throw new ConflictException('Registration is closed.');
    if (tournament._count.participants >= tournament.maxParticipants) {
      throw new ConflictException('This tournament is already full.');
    }

    const account = await this.auth.account(userId);
    if (account.role !== Role.STUDENT) throw new ForbiddenException('Only students can join tournaments.');
    if (tournament.classId) {
      const member = await this.database.client.classMember.findUnique({
        where: { classId_userId: { classId: tournament.classId, userId } },
        select: { userId: true },
      });
      if (!member) throw new ForbiddenException('Only members of the tournament class can join.');
    }

    await this.database.client.participant.createMany({
      data: [{ tournamentId: id, userId }],
      skipDuplicates: true,
    });
    return this.database.client.participant.findUnique({
      where: { tournamentId_userId: { tournamentId: id, userId } },
    });
  }

  async leave(userId: string, id: string) {
    const tournament = await this.database.client.tournament.findUnique({ where: { id } });
    if (!tournament) throw new NotFoundException('Tournament not found.');
    if (tournament.status !== TournamentStatus.OPEN) {
      throw new ConflictException('You cannot leave a tournament after it has started.');
    }
    await this.database.client.participant.deleteMany({
      where: { tournamentId: id, userId },
    });
    return { left: true };
  }

  async start(userId: string, id: string) {
    const tournament = await this.requireOwned(userId, id);
    if (tournament.status !== TournamentStatus.OPEN) throw new ConflictException('The tournament has already started.');
    const participants = await this.database.client.participant.findMany({
      where: { tournamentId: id },
      select: { userId: true },
      orderBy: { userId: 'asc' },
    });
    if (participants.length < 2) throw new BadRequestException('At least two students must join before starting.');

    const ids = participants.map(({ userId: participantId }) => participantId);
    if (tournament.format === TournamentFormat.ROUND_ROBIN) {
      const rounds = roundRobin(ids);
      await this.createRound(
        id,
        tournament as unknown as { baseSeconds: number; incSeconds: number; category: TimeControl['category'] },
        rounds,
        1,
      );
    } else {
      await this.createSwissRound(
        id,
        tournament as unknown as { baseSeconds: number; incSeconds: number; category: TimeControl['category'] },
        ids,
        1,
      );
    }
    await this.database.client.tournament.update({
      where: { id },
      data: { status: TournamentStatus.RUNNING, currentRound: 1 },
    });
    return this.get(userId, id);
  }

  async nextRound(userId: string, id: string) {
    const tournament = await this.requireOwned(userId, id);
    if (tournament.status !== TournamentStatus.RUNNING) throw new ConflictException('The tournament is not running.');

    const previous = await this.database.client.tournamentPairing.findMany({
      where: { tournamentId: id, round: tournament.currentRound },
      select: { gameId: true, resultApplied: true },
    });
    if (previous.length > 0 && previous.some((pairing) => !pairing.resultApplied)) {
      throw new ConflictException('Finish every pair in the current round before advancing.');
    }

    const participants = await this.database.client.participant.findMany({
      where: { tournamentId: id },
      select: { userId: true, points: true },
    });
    const finalRound =
      tournament.format === TournamentFormat.ROUND_ROBIN
        ? participants.length % 2 === 0
          ? participants.length - 1
          : participants.length
        : Math.max(1, Math.ceil(Math.log2(participants.length)));
    if (tournament.currentRound >= finalRound) {
      await this.database.client.tournament.update({
        where: { id },
        data: { status: TournamentStatus.FINISHED, finishedAt: new Date() },
      });
      return this.standings(id);
    }

    const nextRound = tournament.currentRound + 1;
    if (tournament.format === TournamentFormat.ROUND_ROBIN) {
      const rounds = roundRobin(participants.map(({ userId: participantId }) => participantId).sort());
      await this.createRound(id, tournament, rounds, nextRound);
    } else {
      const ids = participants.map(({ userId: participantId }) => participantId);
      await this.createSwissRound(id, tournament, ids, nextRound);
    }
    await this.database.client.tournament.update({
      where: { id },
      data: { currentRound: nextRound },
    });
    return this.get(userId, id);
  }

  async standings(id: string) {
    const rows = await this.database.client.participant.findMany({
      where: { tournamentId: id },
      include: { tournament: { select: { id: true } } },
      orderBy: [{ points: 'desc' }, { buchholz: 'desc' }, { userId: 'asc' }],
    });
    const users = await this.database.client.user.findMany({
      where: { id: { in: rows.map(({ userId }) => userId) } },
      select: { id: true, username: true },
    });
    const names = new Map(users.map((user) => [user.id, user.username]));
    return rows.map((row, index) => ({
      rank: index + 1,
      userId: row.userId,
      username: names.get(row.userId),
      points: row.points,
      buchholz: row.buchholz,
      wins: row.wins,
      draws: row.draws,
      losses: row.losses,
    }));
  }

  private async createSwissRound(
    tournamentId: string,
    tournament: { baseSeconds: number; incSeconds: number; category: TimeControl['category'] },
    ids: string[],
    round: number,
  ) {
    const [participants, previous] = await Promise.all([
      this.database.client.participant.findMany({
        where: { tournamentId },
        select: { userId: true, points: true },
      }),
      this.database.client.tournamentPairing.findMany({
        where: { tournamentId },
        select: { whiteId: true, blackId: true },
      }),
    ]);
    const points = new Map(participants.map((participant) => [participant.userId, participant.points]));
    const previousPairs = new Set(
      previous
        .filter((p): p is { whiteId: string; blackId: string } => p.blackId !== null)
        .map(({ whiteId, blackId }) => [whiteId, blackId].sort().join('|')),
    );
    const pairs = swissPairing(ids, points, previousPairs);
    await this.createRound(tournamentId, tournament, [pairs], round);
  }

  private async createRound(
    tournamentId: string,
    tournament: { baseSeconds: number; incSeconds: number; category: TimeControl['category'] },
    rounds: Array<Array<[string, string]>>,
    round: number,
  ) {
    const pairs = rounds[round - 1] ?? [];
    const control: TimeControl = {
      base: tournament.baseSeconds,
      inc: tournament.incSeconds,
      category: tournament.category,
    };
    for (const [whiteId, blackId] of pairs) {
      const pair = await this.database.client.tournamentPairing.upsert({
        where: {
          tournamentId_round_whiteId_blackId: {
            tournamentId,
            round,
            whiteId,
            blackId,
          },
        },
        update: {},
        create: { tournamentId, round, whiteId, blackId },
      });
      if (pair.gameId) continue;

      const existingGameId = this.games.findTournamentGameId(tournamentId, round, whiteId, blackId);
      if (existingGameId) {
        await this.database.client.tournamentPairing.update({
          where: { id: pair.id },
          data: { gameId: existingGameId },
        });
        continue;
      }

      const [white, black] = await Promise.all([
        this.auth.account(whiteId),
        this.auth.account(blackId),
      ]);
      const game = this.games.startTournamentMatch(
        { id: white.id, username: white.username },
        { id: black.id, username: black.username },
        control,
        tournamentId,
        round,
      );
      await this.database.client.tournamentPairing.update({
        where: { id: pair.id },
        data: { gameId: game.id },
      });
    }
  }

  private async requireOwner(userId: string, classId: string | null) {
    const account = await this.auth.account(userId);
    if (account.role !== Role.TEACHER) throw new ForbiddenException('Only teachers can manage tournaments.');
    if (!classId) return;
    const owned = await this.database.client.class.findFirst({
      where: { id: classId, teacherId: userId },
      select: { id: true },
    });
    if (!owned) throw new ForbiddenException('You do not own this class.');
  }

  private async requireOwned(userId: string, id: string) {
    const tournament = await this.database.client.tournament.findUnique({ where: { id } });
    if (!tournament) throw new NotFoundException('Tournament not found.');
    await this.requireOwner(userId, tournament.classId);
    if (tournament.creatorId !== userId) throw new ForbiddenException('Only the tournament creator can manage it.');
    return tournament;
  }

  private async requireVisible(userId: string, id: string) {
    const tournament = await this.database.client.tournament.findUnique({ where: { id } });
    if (!tournament) throw new NotFoundException('Tournament not found.');
    if (tournament.creatorId === userId || !tournament.classId) return;
    const member = await this.database.client.classMember.findUnique({
      where: { classId_userId: { classId: tournament.classId, userId } },
      select: { userId: true },
    });
    if (!member) throw new ForbiddenException('This tournament is not visible to you.');
  }
}