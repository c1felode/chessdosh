import { ForbiddenException, Injectable, NotFoundException, ServiceUnavailableException } from '@nestjs/common';
import { AuthService } from '../auth/auth.service';
import { DatabaseService } from '../database.service';
import { Prisma, Role } from '../generated/prisma/client';
import { createInviteCode } from './invite-code';

const classFields = {
  id: true,
  name: true,
  code: true,
  teacher: { select: { id: true, username: true, name: true } },
  _count: { select: { members: true } },
} satisfies Prisma.ClassSelect;

type ClassRecord = Prisma.ClassGetPayload<{ select: typeof classFields }>;

function visibleTo(userId: string): Prisma.ClassWhereInput {
  return { OR: [{ teacherId: userId }, { members: { some: { userId } } }] };
}

function classSummary(record: ClassRecord, userId: string) {
  const { id, name, teacher, code, _count } = record;
  const summary = { id, name, teacher, memberCount: _count.members };
  return teacher.id === userId ? { ...summary, code } : summary;
}

@Injectable()
export class ClassesService {
  constructor(private readonly database: DatabaseService, private readonly auth: AuthService) {}

  async requireOwnedByTeacher(userId: string, id: string): Promise<void> {
    const user = await this.auth.account(userId);
    if (user.role !== Role.TEACHER) {
      throw new ForbiddenException('Only the class teacher can watch this class.');
    }
    const record = await this.database.client.class.findFirst({
      where: { id, teacherId: userId },
      select: { id: true },
    });
    if (!record) {
      throw new ForbiddenException('You do not own this class.');
    }
  }

  async create(userId: string, name: string) {
    const user = await this.auth.account(userId);
    if (user.role !== Role.TEACHER) {
      throw new ForbiddenException('Only teachers can create classes.');
    }

    for (let attempt = 0; attempt < 5; attempt += 1) {
      try {
        const record = await this.database.client.class.create({
          data: { name, teacherId: userId, code: createInviteCode() },
          select: classFields,
        });
        return classSummary(record, userId);
      } catch (error) {
        if (!(error instanceof Prisma.PrismaClientKnownRequestError) || error.code !== 'P2002') {
          throw error;
        }
      }
    }
    throw new ServiceUnavailableException('Could not allocate a class invite code. Try again.');
  }

  async join(userId: string, code: string) {
    const user = await this.auth.account(userId);
    if (user.role !== Role.STUDENT) {
      throw new ForbiddenException('Only students can join classes using an invite code.');
    }

    const record = await this.database.client.class.findUnique({ where: { code }, select: { id: true } });
    if (!record) {
      throw new NotFoundException('Class not found.');
    }
    await this.database.client.classMember.createMany({
      data: [{ classId: record.id, userId }],
      skipDuplicates: true,
    });
    return this.get(userId, record.id);
  }

  async list(userId: string) {
    const records = await this.database.client.class.findMany({
      where: visibleTo(userId),
      select: classFields,
      orderBy: [{ name: 'asc' }, { id: 'asc' }],
    });
    return records.map((record) => classSummary(record, userId));
  }

  async get(userId: string, id: string) {
    const record = await this.database.client.class.findFirst({
      where: { id, ...visibleTo(userId) },
      select: classFields,
    });
    if (!record) {
      throw new NotFoundException('Class not found.');
    }
    return classSummary(record, userId);
  }

  async members(userId: string, id: string) {
    const record = await this.database.client.class.findFirst({
      where: { id, ...visibleTo(userId) },
      select: {
        members: {
          orderBy: { user: { username: 'asc' } },
          select: {
            user: {
              select: {
                id: true,
                username: true,
                ratings: { select: { category: true, value: true }, orderBy: { category: 'asc' } },
              },
            },
          },
        },
      },
    });
    if (!record) {
      throw new NotFoundException('Class not found.');
    }
    return record.members.map(({ user }) => user);
  }
}
