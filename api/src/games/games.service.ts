import { ConflictException, Injectable, Logger, NotFoundException, OnModuleDestroy } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { EventEmitter } from 'node:events';
import { performance } from 'node:perf_hooks';
import { setTimeout as delay } from 'node:timers/promises';
import type { MoveInput, TimeControl } from './game-input';
import { GameResultsService } from './game-results.service';
import { GameRoom } from './game-room';
import type { CompletedGame, GameSnapshot, Player } from './game-room';

export type GameEvent = 'game:state' | 'game:move' | 'game:over' | 'draw:offered'
  | 'game:saved' | 'game:save-failed' | 'game:rematch-offered' | 'game:created';
type GameUpdate = (event: GameEvent, state: GameSnapshot) => void;

@Injectable()
export class GamesService implements OnModuleDestroy {
  private readonly logger = new Logger(GamesService.name);
  private readonly rooms = new Map<string, GameRoom>();
  private readonly currentRoom = new Map<string, string>();
  private readonly timers = new Map<string, ReturnType<typeof setTimeout>>();
  private readonly saves = new Set<Promise<void>>();
  private readonly events = new EventEmitter<{ update: [GameEvent, GameSnapshot] }>();
  private readonly pendingSaves = new Map<string, CompletedGame>();
  private readonly outboxTimer: ReturnType<typeof setInterval>;
  private retryInProgress = false;

  constructor(private readonly results: GameResultsService) {
    this.outboxTimer = setInterval(() => void this.retrySaves(), 10_000).unref();
  }

  onUpdate(listener: GameUpdate): () => void {
    this.events.on('update', listener);
    return () => this.events.off('update', listener);
  }

  liveSnapshots(): GameSnapshot[] {
    const now = performance.now();
    const snapshots: GameSnapshot[] = [];
    for (const room of this.rooms.values()) {
      if (this.checkDeadline(room, now) && room.status === 'ACTIVE') {
        snapshots.push(room.snapshot(now));
      }
    }
    return snapshots;
  }

  findTournamentGameId(tournamentId: string, round: number, whiteId: string, blackId: string): string | null {
    const now = performance.now();
    for (const room of this.rooms.values()) {
      if (
        this.checkDeadline(room, now)
        && room.status === 'ACTIVE'
        && room.tournamentId === tournamentId
        && room.round === round
        && room.players.length === 2
        && room.players.some((player) => player.id === whiteId)
        && room.players.some((player) => player.id === blackId)
      ) {
        return room.id;
      }
    }
    return null;
  }

  create(player: Player, control: TimeControl) {
    const now = performance.now();
    this.requireAvailable(player.id, now);
    return this.open(player, control, now).snapshot(now);
  }

  startMatch(white: Player, black: Player, control: TimeControl) {
    const now = performance.now();
    this.requireAvailable(white.id, now);
    this.requireAvailable(black.id, now);
    return this.open(white, control, now, black).snapshot(now);
  }

  startTournamentMatch(white: Player, black: Player, control: TimeControl, tournamentId: string, round: number) {
    const now = performance.now();
    this.requireAvailable(white.id, now);
    this.requireAvailable(black.id, now);
    return this.openTournament(white, black, control, tournamentId, round, now).snapshot(now);
  }

  available(userId: string): boolean {
    return !this.blockingRoom(userId, performance.now());
  }

  join(id: string, player: Player) {
    const now = performance.now();
    const room = this.find(id, now);
    if (room.colorOf(player.id)) return room.snapshot(now);
    if (room.status !== 'WAITING') throw this.notFound();
    this.requireAvailable(player.id, now);
    room.start(player, now);
    this.currentRoom.set(player.id, room.id);
    this.schedule(room);
    return this.publish('game:state', room, now);
  }

  getLive(id: string, userId: string) {
    const now = performance.now();
    const { room } = this.forPlayer(id, userId, now);
    return room.snapshot(now);
  }

  async get(id: string, userId: string) {
    const now = performance.now();
    const room = this.rooms.get(id);
    if (room && this.checkDeadline(room, now)) return this.getLive(id, userId);
    const game = await this.results.find(id, userId);
    if (!game) throw this.notFound();
    return game.state;
  }

  async getPgn(id: string, userId: string): Promise<string> {
    const now = performance.now();
    const room = this.rooms.get(id);
    if (room && this.checkDeadline(room, now)) {
      if (!room.colorOf(userId)) throw this.notFound();
      const game = room.completedGame(now);
      if (!game) throw new ConflictException('A PGN is available after the game finishes.');
      return game.pgn;
    }
    const game = await this.results.find(id, userId);
    if (!game) throw this.notFound();
    return game.pgn;
  }

  move(input: MoveInput, userId: string) {
    const now = performance.now();
    const { room, color } = this.forPlayer(input.gameId, userId, now);
    room.move(color, input, now);
    if (room.status === 'FINISHED') return this.end(room, now);
    this.schedule(room);
    return this.publish('game:move', room, now);
  }

  resign(id: string, userId: string) {
    const now = performance.now();
    const { room, color } = this.forPlayer(id, userId, now);
    room.resign(color, now);
    return this.end(room, now);
  }

  offerDraw(id: string, userId: string) {
    const now = performance.now();
    const { room, color } = this.forPlayer(id, userId, now);
    room.offerDraw(color);
    return this.publish('draw:offered', room, now);
  }

  acceptDraw(id: string, userId: string) {
    const now = performance.now();
    const { room, color } = this.forPlayer(id, userId, now);
    room.acceptDraw(color, now);
    return this.end(room, now);
  }
  declineDraw(id: string, userId: string) {
    const now = performance.now();
    const { room, color } = this.forPlayer(id, userId, now);
    room.declineDraw(color);
    return this.publish('game:state', room, now);
  }

  rematch(id: string, userId: string) {
    const now = performance.now();
    const { room, color } = this.forPlayer(id, userId, now);
    const finished = room.completedGame(now);
    if (!finished) throw new ConflictException('Finish a game before requesting a rematch.');
    if (room.rematchId) return this.getLive(room.rematchId, userId);

    if (room.rematchOfferedBy === color) return room.snapshot(now);
    if (!room.rematchOfferedBy) {
      room.rematchOfferedBy = color;
      return this.publish('game:rematch-offered', room, now);
    }

    const rematch = this.startMatch(finished.players.b, finished.players.w, room.control);
    room.rematchId = rematch.id;
    room.rematchOfferedBy = null;
    this.events.emit('update', 'game:created', rematch);
    return rematch;
  }

  async onModuleDestroy(): Promise<void> {
    clearInterval(this.outboxTimer);
    for (const timer of this.timers.values()) clearTimeout(timer);
    this.timers.clear();
    await Promise.allSettled(this.saves);
    this.rooms.clear();
    this.currentRoom.clear();
    this.pendingSaves.clear();
    this.events.removeAllListeners();
  }

  private open(white: Player, control: TimeControl, now: number, black?: Player): GameRoom {
    const room = new GameRoom(randomUUID(), white, control, now);
    if (black) room.start(black, now);
    this.rooms.set(room.id, room);
    for (const player of room.players) this.currentRoom.set(player.id, room.id);
    this.schedule(room);
    return room;
  }

  private openTournament(
    white: Player,
    black: Player,
    control: TimeControl,
    tournamentId: string,
    round: number,
    now: number,
  ): GameRoom {
    const room = new GameRoom(randomUUID(), white, control, now, tournamentId, round);
    room.start(black, now);
    this.rooms.set(room.id, room);
    for (const player of room.players) this.currentRoom.set(player.id, room.id);
    this.schedule(room);
    return room;
  }

  private find(id: string, now: number): GameRoom {
    const room = this.rooms.get(id);
    if (!room || !this.checkDeadline(room, now)) throw this.notFound();
    return room;
  }

  private forPlayer(id: string, userId: string, now: number) {
    const room = this.find(id, now);
    const color = room.colorOf(userId);
    if (!color) throw this.notFound();
    return { room, color };
  }

  private requireAvailable(userId: string, now: number): void {
    const room = this.blockingRoom(userId, now);
    if (!room) return;
    const message = room.saveStatus === 'pending' ? 'Your previous game result is still being saved.' : 'You already have an unfinished game.';
    throw new ConflictException({ message, gameId: room.id });
  }

  private blockingRoom(userId: string, now: number): GameRoom | undefined {
    const roomId = this.currentRoom.get(userId);
    const room = roomId ? this.rooms.get(roomId) : undefined;
    if (room && this.checkDeadline(room, now) && (room.status !== 'FINISHED' || room.saveStatus === 'pending')) return room;
  }

  private checkDeadline(room: GameRoom, now: number): boolean {
    if (room.millisecondsToDeadline(now) > 0) return true;
    if (room.status === 'FINISHED') {
      this.clearTimer(room.id);
      this.rooms.delete(room.id);
      return false;
    }
    if (room.expire(now)) this.end(room, now);
    return true;
  }

  private end(room: GameRoom, now: number) {
    this.schedule(room);
    const snapshot = this.publish('game:over', room, now);
    const completed = room.completedGame(now);
    if (completed) {
      this.pendingSaves.set(room.id, completed);
      const save = this.save(room, completed).finally(() => this.saves.delete(save));
      this.saves.add(save);
    } else {
      this.releasePlayers(room);
    }
    return snapshot;
  }

  private async save(room: GameRoom, game: CompletedGame): Promise<void> {
    let lastError: unknown;
    for (const retryDelay of [0, 250, 1000, 3000]) {
      if (retryDelay) await delay(retryDelay);
      try {
        room.ratingChanges = await this.results.save(game);
        room.saveStatus = 'saved';
        this.pendingSaves.delete(room.id);
        this.releasePlayers(room);
        this.publish('game:saved', room, performance.now());
        return;
      } catch (error) {
        lastError = error;
      }
    }
    await this.results.queueSave(game, lastError).catch((error) => {
      this.logger.error(`Could not queue result for ${room.id}.`, error);
    });
    room.saveStatus = 'failed';
    this.releasePlayers(room);
    this.logger.error(`Could not save result for ${room.id}.`, lastError);
    this.publish('game:save-failed', room, performance.now());
  }

  private releasePlayers(room: GameRoom): void {
    for (const player of room.players) {
      if (this.currentRoom.get(player.id) === room.id) this.currentRoom.delete(player.id);
    }
  }

  private async retrySaves(): Promise<void> {
    if (this.retryInProgress) return;
    this.retryInProgress = true;
    try {
      for (const [roomId, game] of [...this.pendingSaves]) {
        const room = this.rooms.get(roomId);
        try {
          const ratingChanges = await this.results.save(game);
          this.pendingSaves.delete(roomId);
          if (room) {
            room.ratingChanges = ratingChanges;
            room.saveStatus = 'saved';
            this.releasePlayers(room);
            this.publish('game:saved', room, performance.now());
          }
        } catch {
          // Keep the completed game in memory and retry on the next interval.
        }
      }
      await this.results.retryQueuedSaves().catch(() => undefined);
    } finally {
      this.retryInProgress = false;
    }
  }

  private schedule(room: GameRoom): void {
    this.clearTimer(room.id);
    const delay = Math.max(1, Math.ceil(room.millisecondsToDeadline(performance.now())));
    const timer = setTimeout(() => {
      this.timers.delete(room.id);
      if (this.checkDeadline(room, performance.now()) && !this.timers.has(room.id)) this.schedule(room);
    }, delay);
    this.timers.set(room.id, timer);
    timer.unref();
  }

  private clearTimer(id: string): void {
    const timer = this.timers.get(id);
    if (timer) clearTimeout(timer);
    this.timers.delete(id);
  }

  private publish(event: GameEvent, room: GameRoom, now: number) {
    const snapshot = room.snapshot(now);
    this.events.emit('update', event, snapshot);
    return snapshot;
  }

  private notFound(): NotFoundException {
    return new NotFoundException('Game room not found.');
  }
}
