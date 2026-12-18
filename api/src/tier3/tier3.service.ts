import { BadRequestException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { z } from 'zod';
import { AuthService } from '../auth/auth.service';
import { ClassesService } from '../classes/classes.service';
import { DatabaseService } from '../database.service';
import { Role } from '../generated/prisma/client';
import type { homeworkInput } from './tier3-input';

type HomeworkInput = z.output<typeof homeworkInput>;

type PlayoffMatch = {
  round: number;
  slot: number;
  playerA: string | null;
  playerB: string | null;
  winnerId: string | null;
};

@Injectable()
export class Tier3Service {
  constructor(
    private readonly database: DatabaseService,
    private readonly auth: AuthService,
    private readonly classes: ClassesService,
  ) {}

  async createHomework(userId: string, input: HomeworkInput) {
    await this.classes.requireOwnedByTeacher(userId, input.classId);
    if (!input.puzzleIds.length && !input.lessonIds.length) {
      throw new BadRequestException('At least one puzzle or lesson is required.');
    }
    if (Date.parse(input.dueAt) <= Date.now()) {
      throw new BadRequestException('The homework due date must be in the future.');
    }
    return this.database.client.homework.create({
      data: {
        classId: input.classId,
        title: input.title,
        puzzleIds: input.puzzleIds,
        lessonIds: input.lessonIds,
        dueAt: new Date(input.dueAt),
      },
    });
  }

  async listHomework(userId: string) {
    const memberships = await this.database.client.classMember.findMany({
      where: { userId },
      select: { classId: true },
    });
    const account = await this.auth.account(userId);
    let classIds = memberships.map(({ classId }) => classId);
    if (account.role === Role.TEACHER) {
      const owned = await this.database.client.class.findMany({
        where: { teacherId: userId },
        select: { id: true },
      });
      classIds = [...new Set([...classIds, ...owned.map(({ id }) => id)])];
    }
    const homework = await this.database.client.homework.findMany({
      where: { classId: { in: classIds } },
      include: {
        progress: { where: { userId } },
      },
      orderBy: [{ dueAt: 'asc' }],
    });
    return homework;
  }

  async updateHomeworkProgress(userId: string, homeworkId: string, completedId: string) {
    const homework = await this.database.client.homework.findUnique({ where: { id: homeworkId } });
    if (!homework) throw new NotFoundException('Homework not found.');
    const member = await this.database.client.classMember.findUnique({
      where: { classId_userId: { classId: homework.classId, userId } },
      select: { userId: true },
    });
    if (!member) throw new ForbiddenException('Only class members can update this homework.');
    if (![...homework.puzzleIds, ...homework.lessonIds].includes(completedId)) {
      throw new BadRequestException('The completed item is not in this homework.');
    }
    const progress = await this.database.client.homeworkProgress.findUnique({
      where: { homeworkId_userId: { homeworkId, userId } },
    });
    const completed = [...new Set([...(progress?.completed ?? []), completedId])];
    return this.database.client.homeworkProgress.upsert({
      where: { homeworkId_userId: { homeworkId, userId } },
      update: { completed, updatedAt: new Date() },
      create: { homeworkId, userId, completed },
    });
  }

  async createPlayoff(userId: string, tournamentId: string) {
    const tournament = await this.database.client.tournament.findUnique({ where: { id: tournamentId } });
    if (!tournament) throw new NotFoundException('Tournament not found.');
    if (tournament.creatorId !== userId) throw new ForbiddenException('Only the tournament owner can create a playoff.');

    const existing = await this.database.client.playoffBracket.findUnique({ where: { tournamentId } });
    if (existing) return existing;

    const participants = await this.database.client.participant.findMany({
      where: { tournamentId },
      select: { userId: true, points: true },
      orderBy: [{ points: 'desc' }, { buchholz: 'desc' }, { userId: 'asc' }],
    });
    if (participants.length < 2) throw new BadRequestException('At least two participants are required.');

    const entrants = participants.map(({ userId: id }) => id);
    const size = 2 ** Math.ceil(Math.log2(entrants.length));
    const padded = [...entrants];
    while (padded.length < size) padded.push(null as unknown as string);

    const rounds: PlayoffMatch[][] = [];
    let roundPlayers = padded;
    let roundNumber = 1;
    while (roundPlayers.length >= 2) {
      const matches: PlayoffMatch[] = [];
      for (let index = 0; index < roundPlayers.length; index += 2) {
        matches.push({
          round: roundNumber,
          slot: index / 2 + 1,
          playerA: roundPlayers[index] ?? null,
          playerB: roundPlayers[index + 1] ?? null,
          winnerId: roundPlayers[index] && !roundPlayers[index + 1] ? roundPlayers[index] : null,
        });
      }
      rounds.push(matches);
      roundPlayers = new Array(matches.length).fill(null) as string[];
      roundNumber += 1;
    }
    return this.database.client.playoffBracket.create({
      data: { tournamentId, rounds: rounds as never },
    });
  }

  async getPlayoff(userId: string, tournamentId: string) {
    const tournament = await this.database.client.tournament.findUnique({ where: { id: tournamentId } });
    if (!tournament) throw new NotFoundException('Tournament not found.');
    if (tournament.creatorId !== userId && tournament.classId) {
      const member = await this.database.client.classMember.findUnique({
        where: { classId_userId: { classId: tournament.classId, userId } },
        select: { userId: true },
      });
      if (!member) throw new ForbiddenException('This playoff is not visible to you.');
    }
    const bracket = await this.database.client.playoffBracket.findUnique({ where: { tournamentId } });
    if (!bracket) throw new NotFoundException('Playoff bracket not found.');
    return bracket;
  }
}