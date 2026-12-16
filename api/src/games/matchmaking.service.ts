import { BadRequestException, ConflictException, Injectable, OnModuleDestroy } from '@nestjs/common';
import { randomInt } from 'node:crypto';
import { EventEmitter } from 'node:events';
import { performance } from 'node:perf_hooks';
import { DatabaseService } from '../database.service';
import type { TimeControl } from './game-input';
import { startingRating } from './game-results.service';
import type { Player } from './game-room';
import { GamesService } from './games.service';

type Ticket = { socketId: string };
type Entry = Ticket & { player: Player; control: TimeControl; rating: number; joinedAt: number };
export type Match = { gameId: string; color: 'w' | 'b' };
export type QueueDeparture = { reason: 'expired' | 'unavailable' };

const queueLifetimeMs = 3 * 60_000;
const sameControl = (a: TimeControl, b: TimeControl) => a.base === b.base && a.inc === b.inc;

function range(entry: Entry, now: number): number {
  return 200 + 100 * Math.floor((now - entry.joinedAt) / 10_000);
}

@Injectable()
export class MatchmakingService implements OnModuleDestroy {
  private readonly pending = new Map<string, Ticket>();
  private readonly waiting = new Map<string, Entry>();
  private readonly events = new EventEmitter<{ match: [string, Match]; departure: [string, QueueDeparture] }>();
  private readonly timer = setInterval(() => this.pair(), 1000).unref();

  constructor(private readonly database: DatabaseService, private readonly games: GamesService) {}

  onMatch(listener: (userId: string, match: Match) => void): () => void {
    this.events.on('match', listener);
    return () => this.events.off('match', listener);
  }

  onDeparture(listener: (userId: string, departure: QueueDeparture) => void): () => void {
    this.events.on('departure', listener);
    return () => this.events.off('departure', listener);
  }

  async join(player: Player, socketId: string, control: TimeControl): Promise<{ queued: boolean; match?: Match }> {
    if (control.category === 'CLASSICAL') throw new BadRequestException('Classical games use an invite room.');
    this.requireAvailable(player.id);
    const earlier = this.waiting.get(player.id);
    if (earlier && sameControl(earlier.control, control)) {
      earlier.socketId = socketId;
      return this.checkForMatch(player.id);
    }

    const ticket = { socketId };
    this.waiting.delete(player.id);
    this.pending.set(player.id, ticket);
    try {
      const rating = await this.database.client.rating.findUnique({
        where: { userId_category: { userId: player.id, category: control.category } },
        select: { value: true },
      });
      if (this.pending.get(player.id) !== ticket) return { queued: false };
      this.requireAvailable(player.id);
      this.waiting.set(player.id, { ...ticket, player, control, rating: rating?.value ?? startingRating, joinedAt: performance.now() });
      return this.checkForMatch(player.id);
    } finally {
      if (this.pending.get(player.id) === ticket) this.pending.delete(player.id);
    }
  }

  leave(userId: string, socketId: string): void {
    if (this.pending.get(userId)?.socketId === socketId) this.pending.delete(userId);
    if (this.waiting.get(userId)?.socketId === socketId) this.waiting.delete(userId);
  }

  onModuleDestroy(): void {
    clearInterval(this.timer);
    this.pending.clear();
    this.waiting.clear();
    this.events.removeAllListeners();
  }

  private requireAvailable(userId: string): void {
    if (!this.games.available(userId)) throw new ConflictException('Finish your current room before joining the queue.');
  }

  private checkForMatch(userId: string) {
    const match = this.pair(userId);
    return match ? { queued: false, match } : { queued: this.waiting.has(userId) };
  }

  private pair(newUserId?: string): Match | undefined {
    const now = performance.now();
    for (const [userId, entry] of this.waiting) {
      const expired = now - entry.joinedAt >= queueLifetimeMs;
      if (expired || !this.games.available(userId)) {
        this.waiting.delete(userId);
        this.events.emit('departure', userId, { reason: expired ? 'expired' : 'unavailable' });
      }
    }

    let joinedMatch: Match | undefined;
    const entries = [...this.waiting.values()];
    for (const entry of entries) {
      if (!this.waiting.has(entry.player.id)) continue;
      const partner = entries.find((candidate) => candidate !== entry && this.waiting.has(candidate.player.id)
        && sameControl(entry.control, candidate.control)
        && Math.abs(entry.rating - candidate.rating) <= Math.min(range(entry, now), range(candidate, now)));
      if (!partner) continue;

      const [white, black] = randomInt(2) === 0 ? [entry, partner] : [partner, entry];
      const game = this.games.startMatch(white.player, black.player, entry.control);
      this.waiting.delete(white.player.id);
      this.waiting.delete(black.player.id);
      for (const [player, color] of [[white.player, 'w'], [black.player, 'b']] as const) {
        const match = { gameId: game.id, color };
        if (player.id === newUserId) joinedMatch = match;
        this.events.emit('match', player.id, match);
      }
    }
    return joinedMatch;
  }
}
