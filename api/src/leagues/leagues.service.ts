import { BadRequestException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { z } from 'zod';
import { AuthService } from '../auth/auth.service';
import { DatabaseService } from '../database.service';
import { LeagueStatus, Role } from '../generated/prisma/client';
import type { createLeagueInput } from './leagues-input';

type CreateLeague = z.output<typeof createLeagueInput>;

@Injectable()
export class LeaguesService {
  constructor(private readonly database: DatabaseService, private readonly auth: AuthService) {}

  async create(userId: string, input: CreateLeague) {
    const account = await this.auth.account(userId);
    if (account.role !== Role.TEACHER) throw new ForbiddenException('Only teachers can create leagues.');
    if (input.kind === 'MONTHLY_CLASS') {
      if (!input.classId) throw new BadRequestException('A class league requires classId.');
      const owned = await this.database.client.class.findFirst({
        where: { id: input.classId, teacherId: userId },
        select: { id: true },
      });
      if (!owned) throw new ForbiddenException('You do not own this class.');
    }

    return this.database.client.league.create({
      data: {
        name: input.name,
        kind: input.kind,
        classId: input.classId,
        startsAt: new Date(input.startsAt),
        endsAt: new Date(input.endsAt),
        status: LeagueStatus.ACTIVE,
      },
    });
  }

  async list(userId: string) {
    const [memberships, ownedClasses] = await Promise.all([
      this.database.client.classMember.findMany({
        where: { userId },
        select: { classId: true },
      }),
      this.database.client.class.findMany({
        where: { teacherId: userId },
        select: { id: true },
      }),
    ]);
    const classIds = [...new Set([...memberships.map(({ classId }) => classId), ...ownedClasses.map(({ id }) => id)])];
    return this.database.client.league.findMany({
      where: {
        OR: [
          { kind: 'WEEKLY' },
          { classId: { in: classIds } },
        ],
      },
      orderBy: [{ status: 'asc' }, { endsAt: 'asc' }],
    });
  }

  async join(userId: string, leagueId: string) {
    const league = await this.database.client.league.findUnique({ where: { id: leagueId } });
    if (!league) throw new NotFoundException('League not found.');
    if (league.status !== LeagueStatus.ACTIVE) throw new BadRequestException('This league is not active.');
    if (league.classId) {
      const member = await this.database.client.classMember.findUnique({
        where: { classId_userId: { classId: league.classId, userId } },
        select: { userId: true },
      });
      if (!member) throw new ForbiddenException('Only class members can join this league.');
    }
    await this.database.client.leagueStanding.upsert({
      where: { leagueId_userId: { leagueId, userId } },
      update: {},
      create: { leagueId, userId },
    });
    return this.database.client.leagueStanding.findUnique({
      where: { leagueId_userId: { leagueId, userId } },
    });
  }

  async standings(userId: string, leagueId: string) {
    const league = await this.database.client.league.findUnique({ where: { id: leagueId } });
    if (!league) throw new NotFoundException('League not found.');
    if (league.classId) {
      const account = await this.auth.account(userId);
      if (account.role === Role.TEACHER) {
        const owned = await this.database.client.class.findFirst({
          where: { id: league.classId, teacherId: userId },
          select: { id: true },
        });
        if (!owned) throw new ForbiddenException('You do not own this league.');
      } else {
        const member = await this.database.client.classMember.findUnique({
          where: { classId_userId: { classId: league.classId, userId } },
          select: { userId: true },
        });
        if (!member) throw new ForbiddenException('This league is not visible to you.');
      }
    }

    const rows = await this.database.client.leagueStanding.findMany({
      where: { leagueId },
      orderBy: [{ points: 'desc' }, { wins: 'desc' }, { userId: 'asc' }],
    });
    const users = await this.database.client.user.findMany({
      where: { id: { in: rows.map((row) => row.userId) } },
      select: { id: true, username: true },
    });
    const names = new Map(users.map((user) => [user.id, user.username]));
    return rows.map((row, index) => ({ rank: index + 1, ...row, username: names.get(row.userId) }));
  }
}
