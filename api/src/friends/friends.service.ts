import { ConflictException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { z } from 'zod';
import { AuthService } from '../auth/auth.service';
import { DatabaseService } from '../database.service';
import { FriendStatus } from '../generated/prisma/client';
import type { friendRequestInput } from './friends-input';

type FriendRequest = z.output<typeof friendRequestInput>;

@Injectable()
export class FriendsService {
  constructor(private readonly database: DatabaseService, private readonly auth: AuthService) {}

  async request(userId: string, input: FriendRequest) {
    const account = await this.auth.account(userId);
    const friend = await this.database.client.user.findUnique({
      where: { username: input.username },
      select: { id: true, username: true },
    });
    if (!friend) throw new NotFoundException('User not found.');
    if (friend.id === account.id) throw new ConflictException('You cannot send a friend request to yourself.');

    const existing = await this.database.client.friendship.findFirst({
      where: {
        OR: [
          { userId, friendId: friend.id },
          { userId: friend.id, friendId: userId },
        ],
      },
    });
    if (existing?.status === FriendStatus.ACCEPTED) {
      throw new ConflictException('You are already friends.');
    }
    if (existing) throw new ConflictException('A friend request already exists.');

    return this.database.client.friendship.create({
      data: { userId, friendId: friend.id, status: FriendStatus.PENDING },
      select: { id: true, userId: true, friendId: true, status: true, createdAt: true },
    });
  }

  async accept(userId: string, requesterId: string) {
    if (requesterId === userId) throw new ForbiddenException('Invalid friend request.');
    const request = await this.database.client.friendship.findFirst({
      where: { userId: requesterId, friendId: userId, status: FriendStatus.PENDING },
    });
    if (!request) throw new NotFoundException('Friend request not found.');
    return this.database.client.friendship.update({
      where: { id: request.id },
      data: { status: FriendStatus.ACCEPTED },
      select: { id: true, userId: true, friendId: true, status: true, createdAt: true },
    });
  }

  async list(userId: string) {
    const rows = await this.database.client.friendship.findMany({
      where: {
        OR: [{ userId, status: FriendStatus.ACCEPTED }, { friendId: userId, status: FriendStatus.ACCEPTED }],
      },
      select: {
        userId: true,
        friendId: true,
      },
    });
    const ids = [...new Set(rows.map((row) => row.userId === userId ? row.friendId : row.userId))];
    const users = await this.database.client.user.findMany({
      where: { id: { in: ids } },
      select: { id: true, username: true },
    });
    return users;
  }

  async incoming(userId: string) {
    const rows = await this.database.client.friendship.findMany({
      where: { friendId: userId, status: FriendStatus.PENDING },
      select: { id: true, userId: true, createdAt: true },
    });
    const users = await this.database.client.user.findMany({
      where: { id: { in: rows.map((row) => row.userId) } },
      select: { id: true, username: true },
    });
    const names = new Map(users.map((user) => [user.id, user]));
    return rows.map((row) => ({
      id: row.id,
      createdAt: row.createdAt,
      user: names.get(row.userId) ?? null,
    }));
  }

  async isFriend(userId: string, friendId: string): Promise<boolean> {
    const friendship = await this.database.client.friendship.findFirst({
      where: {
        status: FriendStatus.ACCEPTED,
        OR: [
          { userId, friendId },
          { userId: friendId, friendId: userId },
        ],
      },
      select: { id: true },
    });
    return !!friendship;
  }
}
