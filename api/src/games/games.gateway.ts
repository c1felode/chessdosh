import { HttpException, Logger, OnModuleDestroy } from '@nestjs/common';
import {
  ConnectedSocket, MessageBody, OnGatewayConnection, OnGatewayDisconnect, OnGatewayInit, SubscribeMessage, WebSocketGateway,
} from '@nestjs/websockets';
import type { IncomingMessage } from 'node:http';
import type { Server, Socket } from 'socket.io';
import { AuthService } from '../auth/auth.service';
import { clientOrigins } from '../client-origins';
import { parseInput } from '../parse-input';
import { controlInput, moveInput, roomInput, timeControl } from './game-input';
import type { GameSnapshot, Player } from './game-room';
import { GamesService } from './games.service';
import type { GameEvent } from './games.service';
import { MatchmakingService } from './matchmaking.service';
import type { Match, QueueDeparture } from './matchmaking.service';
import { ClassesService } from '../classes/classes.service';
import { DatabaseService } from '../database.service';
import { z } from 'zod';
import { randomUUID } from 'node:crypto';
import { FriendsService } from '../friends/friends.service';

type SocketData = { player: Player; gameId?: string; classId?: string };
type GameFailure = { status: number; message: string };
type ServerEvents = Record<GameEvent, (state: GameSnapshot) => void> & {
  'game:error': (failure: GameFailure) => void;
  'queue:matched': (match: Match) => void;
  'queue:left': (departure: QueueDeparture) => void;
  'class:games': (states: GameSnapshot[]) => void;
  'class:move': (state: GameSnapshot) => void;
  'challenge:received': (challenge: Challenge) => void;
  'chat:quick': (message: QuickChat) => void;
  'presence:update': (presence: { userId: string; online: boolean }) => void;
  'draw:declined': (payload: { game: GameSnapshot; offeredBy: 'w' | 'b' | null }) => void;
};
type Challenge = { id: string; from: Player; to: Player; control: { base: number; inc: number; category: string }; expiresAt: number };
type QuickChat = { gameId: string; phraseId: string; text: string; from: Player };
type NoEvents = Record<never, never>;
type GameSocket = Socket<NoEvents, ServerEvents, NoEvents, SocketData>;
type GameServer = Server<NoEvents, ServerEvents, NoEvents, SocketData>;

function socketRoom(id: string): string {
  return `game:${id}`;
}

function playerRoom(id: string): string {
  return `player:${id}`;
}

function classRoom(id: string): string {
  return `class:${id}`;
}

const classWatchInput = z.strictObject({ classId: z.string().trim().min(1).max(64) });
const challengeCreateInput = z.strictObject({
  friendId: z.string().trim().min(1).max(64),
  base: z.number().int().min(60).max(3600),
  inc: z.number().int().min(0).max(60),
});
const challengeAcceptInput = z.strictObject({ challengeId: z.string().trim().min(1).max(64) });
const quickChatInput = z.strictObject({
  gameId: z.uuid(),
  phraseId: z.enum(['gg', 'good-game', 'play-again', 'smile']),
});

const quickChatText = {
  gg: 'GG',
  'good-game': 'Хорошая партия!',
  'play-again': 'Ещё раз?',
  smile: '🙂',
} as const;

@WebSocketGateway({
  cors: { origin: clientOrigins },
  allowRequest: (request: IncomingMessage, done: (message: string | null, allow: boolean) => void) => {
    const origin = request.headers.origin;
    done(null, origin === undefined || clientOrigins.includes(origin));
  },
  maxHttpBufferSize: 16 * 1024,
})
export class GamesGateway implements OnGatewayInit<GameServer>, OnGatewayConnection<GameSocket>, OnGatewayDisconnect<GameSocket>, OnModuleDestroy {
  private readonly logger = new Logger(GamesGateway.name);
  private readonly unsubscribe: Array<() => void> = [];
  private readonly disconnectTimers = new Map<string, ReturnType<typeof setTimeout>>();
  private readonly connectedSockets = new Map<string, Set<string>>();
  private readonly challenges = new Map<string, Challenge>();
  private server: GameServer | null = null;

  constructor(
    private readonly games: GamesService,
    private readonly auth: AuthService,
    private readonly matchmaking: MatchmakingService,
    private readonly classes: ClassesService,
    private readonly database: DatabaseService,
    private readonly friends: FriendsService,
  ) { }

  afterInit(server: GameServer): void {
    this.server = server;
    server.use((socket, next) => {
      const token: unknown = socket.handshake.auth.token;
      if (typeof token !== 'string') {
        next(new Error('A bearer access token is required.'));
        return;
      }

      void this.auth.verifyToken(token)
        .then((userId) => this.auth.account(userId))
        .then(({ id, username }) => {
          socket.data.player = { id, username };
          next();
        }, () => next(new Error('Could not authenticate this connection.')));
    });
    this.unsubscribe.push(
      this.games.onUpdate((event, state) => {
        if ((event === 'game:created' || event === 'game:rematch-offered') && state.players.b) {
          server.to([playerRoom(state.players.w.id), playerRoom(state.players.b.id)]).emit(event, state);
        } else {
          server.to(socketRoom(state.id)).emit(event, state);
        }
        if (event === 'game:move' || event === 'game:over' || event === 'game:state') {
          void this.publishClassMove(server, state);
        }
      }),
      this.matchmaking.onMatch((userId, match) => server.to(playerRoom(userId)).emit('queue:matched', match)),
      this.matchmaking.onDeparture((userId, departure) => server.to(playerRoom(userId)).emit('queue:left', departure)),
    );
  }

  handleConnection(socket: GameSocket) {
    const sockets = this.connectedSockets.get(socket.data.player.id) ?? new Set<string>();
    sockets.add(socket.id);
    this.connectedSockets.set(socket.data.player.id, sockets);
    const disconnectTimer = this.disconnectTimers.get(socket.data.player.id);
    if (disconnectTimer) {
      clearTimeout(disconnectTimer);
      this.disconnectTimers.delete(socket.data.player.id);
    }
    this.server?.to(playerRoom(socket.data.player.id)).emit('presence:update', {
      userId: socket.data.player.id,
      online: true,
    });
    return socket.join(playerRoom(socket.data.player.id));
  }

  handleDisconnect(socket: GameSocket): void {
    this.matchmaking.leave(socket.data.player.id, socket.id);
    const sockets = this.connectedSockets.get(socket.data.player.id);
    sockets?.delete(socket.id);
    if (sockets?.size === 0) this.connectedSockets.delete(socket.data.player.id);
    if (sockets?.size === 0) {
      this.server?.to(playerRoom(socket.data.player.id)).emit('presence:update', {
        userId: socket.data.player.id,
        online: false,
      });
    }
    if (sockets?.size === 0 && socket.data.gameId) {
      const userId = socket.data.player.id;
      const gameId = socket.data.gameId;
      const timer = setTimeout(() => {
        this.disconnectTimers.delete(userId);
        try {
          this.games.resign(gameId, userId);
        } catch {
          // The game may already have finished or been removed.
        }
      }, 30_000);
      timer.unref();
      this.disconnectTimers.set(userId, timer);
    }
  }

  onModuleDestroy(): void {
    for (const unsubscribe of this.unsubscribe) unsubscribe();
    for (const timer of this.disconnectTimers.values()) clearTimeout(timer);
    this.disconnectTimers.clear();
    this.connectedSockets.clear();
    this.challenges.clear();
  }

  @SubscribeMessage('queue:join')
  queueJoin(@ConnectedSocket() socket: GameSocket, @MessageBody() body: unknown) {
    return this.respond(socket, () => {
      const { base, inc } = parseInput(controlInput, body, 'Invalid time control.');
      return this.matchmaking.join(socket.data.player, socket.id, timeControl(base, inc));
    });
  }

  @SubscribeMessage('queue:leave')
  queueLeave(@ConnectedSocket() socket: GameSocket) {
    this.matchmaking.leave(socket.data.player.id, socket.id);
    return { ok: true, queued: false };
  }

  @SubscribeMessage('challenge:create')
  createChallenge(@ConnectedSocket() socket: GameSocket, @MessageBody() body: unknown) {
    return this.respond(socket, async () => {
      const input = parseInput(challengeCreateInput, body, 'Invalid challenge.');
      if (!(await this.friends.isFriend(socket.data.player.id, input.friendId))) {
        throw new HttpException('You can only challenge friends.', 403);
      }
      const friend = await this.auth.account(input.friendId);
      const control = timeControl(input.base, input.inc);
      const challenge: Challenge = {
        id: randomUUID(),
        from: socket.data.player,
        to: { id: friend.id, username: friend.username },
        control,
        expiresAt: Date.now() + 5 * 60_000,
      };
      this.challenges.set(challenge.id, challenge);
      this.server?.to(playerRoom(friend.id)).emit('challenge:received', challenge);
      return { ok: true, challenge };
    });
  }

  @SubscribeMessage('challenge:accept')
  acceptChallenge(@ConnectedSocket() socket: GameSocket, @MessageBody() body: unknown) {
    return this.respond(socket, async () => {
      const { challengeId } = parseInput(challengeAcceptInput, body, 'Invalid challenge response.');
      const challenge = this.challenges.get(challengeId);
      if (!challenge || challenge.expiresAt < Date.now()) {
        this.challenges.delete(challengeId);
        throw new HttpException('Challenge not found or expired.', 404);
      }
      if (challenge.to.id !== socket.data.player.id) {
        throw new HttpException('This challenge belongs to another user.', 403);
      }
      const game = this.games.startMatch(challenge.from, challenge.to, challenge.control as ReturnType<typeof timeControl>);
      this.challenges.delete(challengeId);
      return { ok: true, game };
    });
  }

  @SubscribeMessage('presence:ping')
  presencePing(@ConnectedSocket() socket: GameSocket) {
    this.server?.to(playerRoom(socket.data.player.id)).emit('presence:update', {
      userId: socket.data.player.id,
      online: true,
    });
    return { ok: true, online: true };
  }

  @SubscribeMessage('chat:quick')
  quickChat(@ConnectedSocket() socket: GameSocket, @MessageBody() body: unknown) {
    return this.respond(socket, async () => {
      const input = parseInput(quickChatInput, body, 'Invalid quick chat.');
      await this.games.getLive(input.gameId, socket.data.player.id);
      const message: QuickChat = {
        gameId: input.gameId,
        phraseId: input.phraseId,
        text: quickChatText[input.phraseId],
        from: socket.data.player,
      };
      this.server?.to(socketRoom(input.gameId)).emit('chat:quick', message);
      return { ok: true, message };
    });
  }

  @SubscribeMessage('class:watch')
  watchClass(@ConnectedSocket() socket: GameSocket, @MessageBody() body: unknown) {
    return this.respond(socket, async () => {
      const { classId } = parseInput(classWatchInput, body, 'Invalid class watch request.');
      await this.classes.requireOwnedByTeacher(socket.data.player.id, classId);

      if (socket.data.classId && socket.data.classId !== classId) {
        await socket.leave(classRoom(socket.data.classId));
      }
      await socket.join(classRoom(classId));
      socket.data.classId = classId;

      const memberIds = await this.classMemberIds(classId);
      const states = this.games.liveSnapshots().filter((state) =>
        memberIds.has(state.players.w.id) || (!!state.players.b && memberIds.has(state.players.b.id)),
      );
      socket.emit('class:games', states);
      return { ok: true, classId, games: states };
    });
  }

  @SubscribeMessage('game:join')
  join(@ConnectedSocket() socket: GameSocket, @MessageBody() body: unknown) {
    return this.withGame(socket, async () => {
      const { gameId } = this.roomPayload(body);
      this.games.join(gameId, socket.data.player);
      if (socket.data.gameId && socket.data.gameId !== gameId) await socket.leave(socketRoom(socket.data.gameId));
      await socket.join(socketRoom(gameId));
      socket.data.gameId = gameId;
      const state = this.games.getLive(gameId, socket.data.player.id);
      socket.emit('game:state', state);
      return state;
    });
  }

  @SubscribeMessage('game:move')
  move(@ConnectedSocket() socket: GameSocket, @MessageBody() body: unknown) {
    return this.withGame(socket, () => {
      const input = parseInput(moveInput, body, 'Invalid move.');
      return this.games.move(input, socket.data.player.id);
    });
  }

  @SubscribeMessage('game:resign')
  resign(@ConnectedSocket() socket: GameSocket, @MessageBody() body: unknown) {
    return this.withGame(socket, () => this.games.resign(this.roomPayload(body).gameId, socket.data.player.id));
  }

  @SubscribeMessage('game:rematch')
  rematch(@ConnectedSocket() socket: GameSocket, @MessageBody() body: unknown) {
    return this.withGame(socket, () => this.games.rematch(this.roomPayload(body).gameId, socket.data.player.id));
  }

  @SubscribeMessage('draw:offer')
  offerDraw(@ConnectedSocket() socket: GameSocket, @MessageBody() body: unknown) {
    return this.withGame(socket, () => this.games.offerDraw(this.roomPayload(body).gameId, socket.data.player.id));
  }

  @SubscribeMessage('draw:accept')
  acceptDraw(@ConnectedSocket() socket: GameSocket, @MessageBody() body: unknown) {
    return this.withGame(socket, () => this.games.acceptDraw(this.roomPayload(body).gameId, socket.data.player.id));
  }

  @SubscribeMessage('draw:decline')
  declineDraw(@ConnectedSocket() socket: GameSocket, @MessageBody() body: unknown) {
    return this.withGame(socket, () => {
      const { gameId } = this.roomPayload(body);
      const before = this.games.getLive(gameId, socket.data.player.id);
      const offeredBy = before.drawOfferedBy;
      const game = this.games.declineDraw(gameId, socket.data.player.id);
      this.server?.to(socketRoom(gameId)).emit('draw:declined', { game, offeredBy });
      return game;
    });
  }

  private async classMemberIds(classId: string): Promise<Set<string>> {
    const members = await this.database.client.classMember.findMany({
      where: { classId },
      select: { userId: true },
    });
    return new Set(members.map(({ userId }) => userId));
  }

  private async publishClassMove(server: GameServer, state: GameSnapshot): Promise<void> {
    const playerIds = [state.players.w.id, state.players.b?.id].filter((id): id is string => !!id);
    const memberships = await this.database.client.classMember.findMany({
      where: { userId: { in: playerIds } },
      select: { classId: true },
      distinct: ['classId'],
    });
    for (const { classId } of memberships) {
      server.to(classRoom(classId)).emit('class:move', state);
    }
  }

  private roomPayload(body: unknown) {
    return parseInput(roomInput, body, 'Invalid room request.');
  }

  private withGame(socket: GameSocket, action: () => GameSnapshot | Promise<GameSnapshot>) {
    return this.respond(socket, async () => ({ game: await action() }));
  }

  private async respond<T extends object>(socket: GameSocket, action: () => T | Promise<T>) {
    try {
      return { ok: true, ...await action() };
    } catch (error) {
      if (!(error instanceof HttpException)) this.logger.error('Unexpected game action failure.', error);
      const failure = error instanceof HttpException
        ? { status: error.getStatus(), message: error.message }
        : { status: 500, message: 'Could not process the game action.' };
      socket.emit('game:error', failure);
      return { ok: false, error: failure };
    }
  }
}