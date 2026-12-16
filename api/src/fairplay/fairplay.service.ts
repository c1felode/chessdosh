import { ForbiddenException, Injectable } from '@nestjs/common';
import { z } from 'zod';
import { AuthService } from '../auth/auth.service';
import { ClassesService } from '../classes/classes.service';
import { DatabaseService } from '../database.service';
import { Role } from '../generated/prisma/client';
import { GamesService } from '../games/games.service';
import type { fairPlayReportInput } from './fairplay-input';

type FairPlayInput = z.output<typeof fairPlayReportInput>;

@Injectable()
export class FairPlayService {
  constructor(
    private readonly database: DatabaseService,
    private readonly auth: AuthService,
    private readonly classes: ClassesService,
    private readonly games: GamesService,
  ) {}

  async report(userId: string, input: FairPlayInput) {
    const game = await this.games.get(input.gameId, userId);
    if (game.players.w.id !== userId && game.players.b?.id !== userId) {
      throw new ForbiddenException('Only game participants can report fair-play statistics.');
    }

    const flags: Array<{ type: string; score: number; note: string }> = [];
    if (input.stats.accuracy !== undefined && input.stats.accuracy >= 92) {
      flags.push({
        type: 'accuracy',
        score: input.stats.accuracy,
        note: 'Unusually high Stockfish agreement over the sampled moves.',
      });
    }
    if (input.stats.timingUniformity !== undefined && input.stats.timingUniformity >= 90) {
      flags.push({
        type: 'timing',
        score: input.stats.timingUniformity,
        note: 'Move timing was unusually uniform over the sampled moves.',
      });
    }
    if (input.stats.tabSwitches !== undefined && input.stats.tabSwitches >= 5) {
      flags.push({
        type: 'tabs',
        score: input.stats.tabSwitches,
        note: 'Multiple tab or window switches were recorded.',
      });
    }

    if (flags.length > 0) {
      await this.database.client.fairPlayFlag.createMany({
        data: flags.map((flag) => ({
          gameId: input.gameId,
          userId,
          type: flag.type,
          score: flag.score,
          note: flag.note,
        })),
      });
    }
    return {
      recorded: flags.length,
      caution: 'Signals indicate that a game may deserve review; they are not a cheat determination.',
    };
  }

  async classFlags(userId: string, classId: string) {
    const account = await this.auth.account(userId);
    if (account.role !== Role.TEACHER) throw new ForbiddenException('Only teachers can view fair-play flags.');
    await this.classes.requireOwnedByTeacher(userId, classId);

    const members = await this.database.client.classMember.findMany({
      where: { classId },
      select: { userId: true },
    });
    const memberIds = members.map((member) => member.userId);
    return this.database.client.fairPlayFlag.findMany({
      where: { userId: { in: memberIds } },
      select: {
        id: true,
        gameId: true,
        userId: true,
        type: true,
        score: true,
        note: true,
        createdAt: true,
      },
      orderBy: [{ createdAt: 'desc' }],
      take: 500,
    });
  }
}
