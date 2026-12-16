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

type SocketData = { player: Player; gameId?: string };
type GameFailure = { status: number; message: string };
type ServerEvents = Record<GameEvent, (state: GameSnapshot) => void> & {
  'game:error': (failure: GameFailure) => void;
  'queue:matched': (match: Match) => void;
  'queue:left': (departure: QueueDeparture) => void;
};
type NoEvents = Record<never, never>;
type GameSocket = Socket<NoEvents, ServerEvents, NoEvents, SocketData>;
type GameServer = Server<NoEvents, ServerEvents, NoEvents, SocketData>;

function socketRoom(id: string): string {
  return `game:${id}`;
}

function playerRoom(id: string): string {
  return `player:${id}`;
}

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

  constructor(private readonly games: GamesService, private readonly auth: AuthService, private readonly matchmaking: MatchmakingService) {}

  afterInit(server: GameServer): void {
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
      }),
      this.matchmaking.onMatch((userId, match) => server.to(playerRoom(userId)).emit('queue:matched', match)),
      this.matchmaking.onDeparture((userId, departure) => server.to(playerRoom(userId)).emit('queue:left', departure)),
    );
  }

  handleConnection(socket: GameSocket) {
    return socket.join(playerRoom(socket.data.player.id));
  }

  handleDisconnect(socket: GameSocket): void {
    this.matchmaking.leave(socket.data.player.id, socket.id);
  }

  onModuleDestroy(): void {
    for (const unsubscribe of this.unsubscribe) unsubscribe();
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
