import { BadRequestException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { createHash } from 'node:crypto';
import { Chess } from 'chess.js';
import { z } from 'zod';
import { DatabaseService } from '../database.service';
import { Category, Language, Prisma } from '../generated/prisma/client';
import type { coachExplainInput } from './coach-input';
import { GamesService } from '../games/games.service';
import { ask } from './llm-pool';

type CoachInput = z.output<typeof coachExplainInput>;

const systemPrompt = `You are a kind chess coach for a school student.
Only explain the verified chess facts supplied by the engine.
Do not change moves or invent chess facts.
Answer in the requested language in two short sentences.`;

@Injectable()
export class CoachService {
  constructor(private readonly database: DatabaseService, private readonly games: GamesService) {}

  async explain(input: CoachInput, userId: string) {
    const snapshot = await this.games.get(input.gameId, userId).catch((error) => {
      throw error instanceof NotFoundException ? new ForbiddenException('You are not an authorized participant in this game.') : error;
    });
    if (snapshot.players.w.id !== userId && (!snapshot.players.b || snapshot.players.b.id !== userId)) {
      throw new ForbiddenException('You are not an authorized participant in this game.');
    }

    this.verifyHistoryAndMoves(snapshot.moves, input);

    const db = this.database.client;
    const rating = input.rating ?? await this.approximateRating(userId, snapshot.control.category);
    const key = createHash('sha256')
      .update([
        input.fen,
        input.played,
        input.best,
        input.evalBefore,
        input.evalAfter,
        rating,
        input.lang,
      ].join('|'))
      .digest('hex');

    await db.$transaction(async (tx) => {
      const count = await tx.coachExplanation.count({ where: { gameId: input.gameId, userId } });
      if (count >= 3) throw new BadRequestException('This player has reached three explanations for this game.');
      await tx.coachExplanation.create({ data: { gameId: input.gameId, userId } });
    }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable, maxWait: 3000, timeout: 6000 });

    const hit = await db.coachCache.findUnique({ where: { key } });
    if (hit) return { text: hit.text, source: 'cache', warning: 'AI explanations can be inaccurate; engine-verified moves.' };

    const userPrompt = [
      `Language: ${input.lang}`,
      `Approximate student rating: ${rating}`,
      `Position FEN: ${input.fen}`,
      `Played move: ${input.played}`,
      `Engine eval after played move: ${input.evalAfter}`,
      `Best move: ${input.best}`,
      `Engine eval before: ${input.evalBefore}`,
    ].join('\n');

    const ai = await ask(systemPrompt, userPrompt, input.lang);
    if (ai) {
      const cacheSize = await db.coachCache.count();
      if (cacheSize >= 5000) {
        const oldest = await db.coachCache.findMany({
          orderBy: { createdAt: 'asc' },
          select: { key: true },
          take: 500,
        });
        await db.coachCache.deleteMany({
          where: { key: { in: oldest.map((entry) => entry.key) } },
        });
      }
      await db.coachCache.upsert({
        where: { key },
        update: {},
        create: { key, lang: Language[input.lang], text: ai.text, source: ai.provider },
      });
      return { text: ai.text, source: ai.provider, warning: 'AI explanations can be inaccurate; engine-verified moves.' };
    }

    return {
      text: this.template(input),
      source: 'template',
      warning: 'AI explanations can be inaccurate; engine-verified moves.',
    };
  }

  private verifyHistoryAndMoves(history: string[], input: CoachInput): void {
    const chess = new Chess();
    let positionFound = false;
    let playedMatchesHistory = false;

    if (chess.fen() === input.fen) {
      positionFound = true;
      if (history[0]) {
        try {
          const played = new Chess(chess.fen()).move(input.played);
          if (played.san === history[0]) playedMatchesHistory = true;
        } catch {
          throw new BadRequestException('The played move is not legal in the supplied position.');
        }
      }
    }
    for (let index = 0; index < history.length; index++) {
      const before = chess.fen();
      if (before === input.fen) {
        try {
          const played = new Chess(before).move(input.played);
          if (played.san === history[index]) playedMatchesHistory = true;
        } catch {
          throw new BadRequestException('The played move is not legal in the supplied position.');
        }
      }
      try {
        chess.move(history[index]);
      } catch {
        throw new BadRequestException('The game history contains an invalid move.');
      }
      if (chess.fen() === input.fen) {
        positionFound = true;
        if (history[index + 1]) {
          try {
            const played = new Chess(chess.fen()).move(input.played);
            if (played.san === history[index + 1]) playedMatchesHistory = true;
          } catch {
            throw new BadRequestException('The played move is not legal in the supplied position.');
          }
        }
      }
    }
    if (chess.fen() === input.fen) positionFound = true;

    try {
      const positionChess = new Chess(input.fen);
      positionChess.move(input.played);
      positionChess.reset();
      positionChess.load(input.fen);
      positionChess.move(input.best);
    } catch {
      throw new BadRequestException('The supplied position or one of its moves is invalid.');
    }

    if (!positionFound) throw new BadRequestException('The supplied position is not in this game history.');
    if (!playedMatchesHistory) throw new BadRequestException('The played move does not match this game position.');
  }

  private async approximateRating(userId: string, category: string): Promise<number> {
    const rating = await this.database.client.rating.findUnique({
      where: { userId_category: { userId, category: category as Category } },
      select: { value: true },
    });
    return rating?.value ?? 800;
  }

  private template(input: CoachInput): string {
    const loss = Math.abs(input.evalBefore - input.evalAfter).toFixed(1);
    if (input.lang === 'uz') {
      return `${input.played} yurishi zaif edi (~${loss} piyoda yo'qotildi). Yaxshisi: ${input.best}.`;
    }
    if (input.lang === 'en') {
      return `${input.played} was weak (lost ~${loss} pawns). Better was ${input.best}.`;
    }
    return `Ход ${input.played} слабый (потеря ~${loss} пешки). Лучше было ${input.best}.`;
  }
}
