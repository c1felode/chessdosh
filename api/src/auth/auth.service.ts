import { ConflictException, Injectable, ServiceUnavailableException, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { compare, hash } from 'bcrypt';
import type { z } from 'zod';
import { DatabaseService } from '../database.service';
import { Category, Prisma } from '../generated/prisma/client';
import type { loginInput, registerInput } from './auth-input';

const accountFields = {
  id: true,
  username: true,
  name: true,
  role: true,
  lang: true,
} satisfies Prisma.UserSelect;

type Account = Prisma.UserGetPayload<{ select: typeof accountFields }>;

const passwordCost = 12;
// Compare against a valid hash even when the username is unknown.
const dummyHash = '$2b$12$n7pw..1TbJHXGRqL5mo0d.1wokJ3RsJPwRGMRa4BbQFYnK0kOYkG2';

@Injectable()
export class AuthService {
  constructor(private readonly database: DatabaseService, private readonly jwt: JwtService) {}

  async register(input: z.output<typeof registerInput>) {
    this.requireSigningSecret();
    const { password, ...account } = input;
    const passwordHash = await hash(password, passwordCost);
    let user: Account;
    try {
      user = await this.database.client.user.create({
        data: {
          ...account,
          passwordHash,
          ratings: {
            create: [{ category: Category.BULLET }, { category: Category.BLITZ }, { category: Category.RAPID }],
          },
        },
        select: accountFields,
      });
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
        throw new ConflictException('This username is already taken.');
      }
      throw error;
    }
    return this.issueSession(user);
  }

  async login(input: z.output<typeof loginInput>) {
    this.requireSigningSecret();
    const record = await this.database.client.user.findUnique({
      where: { username: input.username },
      select: { ...accountFields, passwordHash: true },
    });
    const matched = await compare(input.password, record?.passwordHash ?? dummyHash);
    if (!record || !matched) {
      throw new UnauthorizedException('Invalid username or password.');
    }

    const { id, username, name, role, lang } = record;
    return this.issueSession({ id, username, name, role, lang });
  }

  async account(userId: string): Promise<Account> {
    const user = await this.database.client.user.findUnique({ where: { id: userId }, select: accountFields });
    if (!user) {
      throw new UnauthorizedException('Invalid account.');
    }
    return user;
  }

  async verifyToken(token: string): Promise<string> {
    this.requireSigningSecret();
    const claims = await this.jwt.verifyAsync<{ sub?: unknown }>(token).catch(() => {
      throw new UnauthorizedException('Invalid or expired access token.');
    });
    if (typeof claims.sub !== 'string' || !claims.sub) {
      throw new UnauthorizedException('Invalid or expired access token.');
    }
    return claims.sub;
  }

  private async issueSession(user: Account) {
    const accessToken = await this.jwt.signAsync({ sub: user.id });
    return { accessToken, user };
  }

  private requireSigningSecret(): void {
    if (Buffer.byteLength(process.env.JWT_SECRET ?? '', 'utf8') < 32) {
      throw new ServiceUnavailableException('Authentication is not configured.');
    }
  }
}
