import { BadRequestException, ConflictException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { z } from 'zod';
import { Chess } from 'chess.js';
import { randomBytes } from 'node:crypto';
import { AuthService } from '../auth/auth.service';
import { DatabaseService } from '../database.service';
import { Prisma, Role } from '../generated/prisma/client';
import type { boardScanInput, interSchoolInput, interSchoolMatchInput, schoolInput, telegramLinkInput, telegramVerifyInput } from './tier3-rest-input';

type TelegramInput = z.output<typeof telegramLinkInput>;
type TelegramVerifyInput = z.output<typeof telegramVerifyInput>;
type BoardInput = z.output<typeof boardScanInput>;
type SchoolInput = z.output<typeof schoolInput>;
type InterSchoolInput = z.output<typeof interSchoolInput>;
type InterSchoolMatchInput = z.output<typeof interSchoolMatchInput>;


@Injectable()
export class Tier3ExtendedService {
  constructor(private readonly database: DatabaseService, private readonly auth: AuthService) {}

  async linkTelegram(userId: string, input: TelegramInput) {
    await this.auth.account(userId);
    const verificationCode = randomBytes(9).toString('hex').toUpperCase().slice(0, 12);
    return this.database.client.telegramLink.upsert({
      where: { userId },
      update: { chatId: input.chatId, username: input.username, verificationCode, verified: false },
      create: { userId, chatId: input.chatId, username: input.username, verificationCode, verified: false },
    });
  }

  async verifyTelegram(userId: string, input: TelegramVerifyInput) {
    const link = await this.database.client.telegramLink.findFirst({
      where: { userId, verificationCode: input.code },
    });
    if (!link) throw new BadRequestException('Telegram verification code is invalid.');
    const token = process.env.TELEGRAM_BOT_TOKEN;
    if (!token) throw new BadRequestException('Telegram bot is not configured.');
    try {
      const response = await fetch(`https://api.telegram.org/bot${token}/getUpdates`, {
        signal: AbortSignal.timeout(8000),
      });
      if (!response.ok) throw new BadRequestException('Could not check Telegram verification.');
      const data = await response.json() as {
        ok?: boolean;
        result?: Array<{ message?: { text?: string; chat?: { id?: number } } }>;
      };
      const update = data.result?.find((item) =>
        item.message?.text === `/start ${input.code}`,
      );
      if (!update?.message?.chat?.id) throw new BadRequestException('Verification command was not found.');
      const verifiedChatId = String(update.message.chat.id);
      await this.database.client.telegramLink.update({
        where: { userId },
        data: { chatId: verifiedChatId, verified: true, verificationCode: null },
      });
      return { verified: true };
    } catch (error) {
      if (error instanceof BadRequestException) throw error;
      throw new BadRequestException('Could not verify Telegram chat.');
    }
  }

  async notifyTournament(userId: string, tournamentId: string) {
    const tournament = await this.database.client.tournament.findUnique({ where: { id: tournamentId } });
    if (!tournament) throw new NotFoundException('Tournament not found.');
    if (tournament.creatorId !== userId) throw new ForbiddenException('Only the tournament owner can send notifications.');

    const link = await this.database.client.telegramLink.findUnique({ where: { userId } });
    if (!link) throw new NotFoundException('Telegram chat is not linked.');
    if (!link.verified) return { sent: false, reason: 'telegram_chat_not_verified', tournamentId };
    const token = process.env.TELEGRAM_BOT_TOKEN;
    if (!token) {
      return { sent: false, reason: 'telegram_bot_token_missing', tournamentId };
    }
    try {
      const response = await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          chat_id: link.chatId,
          text: `Chessdosh tournament "${tournament.name}" is starting soon.`,
        }),
        signal: AbortSignal.timeout(8000),
      });
      if (!response.ok) return { sent: false, reason: 'telegram_delivery_failed', tournamentId };
      return { sent: true, tournamentId };
    } catch {
      return { sent: false, reason: 'telegram_delivery_failed', tournamentId };
    }
  }

  async scanBoard(userId: string, input: BoardInput) {
    await this.auth.account(userId);
    if (!input.imageProvided && !input.fen) {
      throw new BadRequestException('Provide an image or a verified FEN.');
    }

    let fen = input.fen ?? null;
    let status = 'manual_or_pending';
    if (input.fen) {
      try {
        fen = new Chess(input.fen).fen();
        status = 'fen_verified';
      } catch {
        throw new BadRequestException('The supplied FEN is invalid.');
      }
    }

    let provider = 'manual';
    if (!fen && input.imageProvided && input.imageBase64 &&
      process.env.BOARD_VISION_PROVIDER === 'gemini' && process.env.GEMINI_API_KEY) {
      const model = process.env.GEMINI_MODEL || 'gemini-flash-lite-latest';
      const extracted = await this.extractFenWithGemini(
        input.imageBase64,
        input.mimeType ?? 'image/jpeg',
        model,
      );
      if (extracted) {
        fen = extracted;
        status = 'fen_verified';
        provider = 'gemini';
      } else {
        status = 'vision_failed_pending_manual';
        provider = 'gemini';
      }
    }
    const scan = await this.database.client.boardScan.create({
      data: { userId, fen, status, provider },
    });
    return {
      id: scan.id,
      status,
      fen,
      provider,
      bestMove: fen ? this.bestMoveForFen(fen) : null,
      notice: 'Photo recognition is not claimed until a vision provider is implemented.',
    };
  }

  private bestMoveForFen(fen: string): string | null {
    try {
      const chess = new Chess(fen);
      const moves = chess.moves({ verbose: true });
      return moves.find((move) => move.san.includes('#'))?.san
        ?? moves.find((move) => move.captured)?.san
        ?? moves[0]?.san
        ?? null;
    } catch {
      return null;
    }
  }

  private async extractFenWithGemini(
    imageBase64: string,
    mimeType: string,
    model: string,
  ): Promise<string | null> {
    try {
      const response = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`,
        {
          method: 'POST',
          headers: {
            'x-goog-api-key': process.env.GEMINI_API_KEY!,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            contents: [{
              role: 'user',
              parts: [
                {
                  text: 'Analyze this chessboard image. Return only one valid FEN string for the displayed position, with no markdown or explanation.',
                },
                {
                  inlineData: { mimeType, data: imageBase64 },
                },
              ],
            }],
            generationConfig: { temperature: 0, maxOutputTokens: 100 },
          }),
          signal: AbortSignal.timeout(12000),
        },
      );
      if (!response.ok) return null;
      const data = await response.json() as {
        candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
      };
      const text = data.candidates?.[0]?.content?.parts
        ?.map((part) => part.text ?? '')
        .join('')
        .trim()
        .replace(/```[^\\n]*\\n?|```/g, '')
        .trim();
      if (!text) return null;
      try {
        return new Chess(text).fen();
      } catch {
        return null;
      }
    } catch {
      return null;
    }
  }

  async createSchool(userId: string, input: SchoolInput) {
    const account = await this.auth.account(userId);
    if (account.role !== Role.ADMIN) throw new ForbiddenException('Only school admins can create schools.');
    return this.database.client.school.create({
      data: { name: input.name, city: input.city, adminIds: [userId] },
    });
  }

  async listSchools() {
    return this.database.client.school.findMany({ orderBy: [{ name: 'asc' }, { id: 'asc' }] });
  }

  async createInterSchoolTournament(userId: string, input: InterSchoolInput) {
    const account = await this.auth.account(userId);
    if (account.role !== Role.ADMIN) throw new ForbiddenException('Only school admins can create inter-school tournaments.');
    const schools = await this.database.client.school.findMany({
      where: { id: { in: input.schoolIds } },
      select: { id: true, adminIds: true },
    });
    if (schools.length !== input.schoolIds.length) throw new BadRequestException('One or more schools do not exist.');
    if (!schools.every((school) => school.adminIds.includes(userId))) {
      throw new ForbiddenException('You are not an admin of every participating school.');
    }

    return this.database.client.$transaction(async (tx) => {
      const tournament = await tx.interSchoolTournament.create({
        data: {
          name: input.name,
          schoolIds: input.schoolIds,
          startsAt: new Date(input.startsAt),
        },
      });
      await tx.interSchoolStanding.createMany({
        data: input.schoolIds.map((schoolId) => ({ tournamentId: tournament.id, schoolId })),
        skipDuplicates: true,
      });
      return tournament;
    });
  }

  async listInterSchoolTournaments() {
    return this.database.client.interSchoolTournament.findMany({
      orderBy: [{ startsAt: 'asc' }, { id: 'asc' }],
    });
  }

  async interSchoolStandings(tournamentId: string) {
    const tournament = await this.database.client.interSchoolTournament.findUnique({ where: { id: tournamentId } });
    if (!tournament) throw new NotFoundException('Inter-school tournament not found.');
    const rows = await this.database.client.interSchoolStanding.findMany({
      where: { tournamentId },
      orderBy: [{ points: 'desc' }, { wins: 'desc' }, { schoolId: 'asc' }],
    });
    const schools = await this.database.client.school.findMany({
      where: { id: { in: rows.map((row) => row.schoolId) } },
      select: { id: true, name: true },
    });
    const names = new Map(schools.map((school) => [school.id, school.name]));
    return rows.map((row, index) => ({ rank: index + 1, schoolName: names.get(row.schoolId), ...row }));
  }

  async createInterSchoolMatch(userId: string, tournamentId: string, input: InterSchoolMatchInput) {
    const account = await this.auth.account(userId);
    if (account.role !== Role.ADMIN) throw new ForbiddenException('Only school admins can create matches.');
    const tournament = await this.database.client.interSchoolTournament.findUnique({ where: { id: tournamentId } });
    if (!tournament) throw new NotFoundException('Inter-school tournament not found.');
    if (tournament.status === 'FINISHED') throw new ConflictException('A finished tournament cannot create matches.');
    if (!tournament.schoolIds.includes(input.schoolAId) || !tournament.schoolIds.includes(input.schoolBId)) {
      throw new BadRequestException('Both schools must participate in this tournament.');
    }

    const schools = await this.database.client.school.findMany({
      where: { id: { in: [input.schoolAId, input.schoolBId] } },
      select: { id: true, adminIds: true },
    });
    if (schools.length !== 2) throw new BadRequestException('Both schools must exist.');
    if (!schools.every((school) => school.adminIds.includes(userId))) {
      throw new ForbiddenException('You must administer both participating schools.');
    }

    const existing = await this.database.client.interSchoolMatch.findUnique({
      where: { tournamentId_matchId: { tournamentId, matchId: input.matchId } },
    });
    if (existing) {
      if (existing.schoolAId !== input.schoolAId || existing.schoolBId !== input.schoolBId) {
        throw new ConflictException('This match ID belongs to a different matchup.');
      }
      return existing;
    }
    return this.database.client.interSchoolMatch.create({
      data: {
        tournamentId,
        matchId: input.matchId,
        schoolAId: input.schoolAId,
        schoolBId: input.schoolBId,
      },
    });
  }

  async recordInterSchoolResult(userId: string, tournamentId: string, body: unknown) {
    const account = await this.auth.account(userId);
    if (account.role !== Role.ADMIN) throw new ForbiddenException('Only school admins can record inter-school results.');
    const input = z.strictObject({
      matchId: z.string().trim().min(1).max(64),
      schoolId: z.string().trim().min(1).max(64),
      result: z.enum(['win', 'draw', 'loss']),
    }).safeParse(body);
    if (!input.success) throw new BadRequestException('Invalid inter-school result.');

    const tournament = await this.database.client.interSchoolTournament.findUnique({ where: { id: tournamentId } });
    if (!tournament) throw new NotFoundException('Inter-school tournament not found.');
    if (tournament.status === 'FINISHED') throw new ConflictException('A finished inter-school tournament cannot be changed.');
    if (!tournament.schoolIds.includes(input.data.schoolId)) throw new BadRequestException('School is not in this tournament.');
    const match = await this.database.client.interSchoolMatch.findUnique({
      where: { tournamentId_matchId: { tournamentId, matchId: input.data.matchId } },
    });
    if (!match) throw new BadRequestException('This match is not registered in the tournament.');
    if (match.schoolAId !== input.data.schoolId && match.schoolBId !== input.data.schoolId) {
      throw new BadRequestException('This school is not a participant in the match.');
    }
    const previouslyRecorded = await this.database.client.interSchoolResult.findUnique({
      where: {
        tournamentId_matchId_schoolId: {
          tournamentId,
          matchId: input.data.matchId,
          schoolId: input.data.schoolId,
        },
      },
    });
    if (previouslyRecorded) {
      if (previouslyRecorded.result !== input.data.result) {
        throw new ConflictException('This match result is already recorded with a different outcome.');
      }
      return this.database.client.interSchoolStanding.findUnique({
        where: { tournamentId_schoolId: { tournamentId, schoolId: input.data.schoolId } },
      });
    }
    if (match.status !== 'OPEN') throw new ConflictException('This match is already finalized.');
    const school = await this.database.client.school.findUnique({
      where: { id: input.data.schoolId },
      select: { adminIds: true },
    });
    if (!school?.adminIds.includes(userId)) {
      throw new ForbiddenException('You are not an admin of this school.');
    }

    return this.database.client.$transaction(async (tx) => {
      const lockedRows = await tx.$queryRaw<Array<{ id: string; status: string }>>`
        SELECT "id", "status"
        FROM "InterSchoolMatch"
        WHERE "tournamentId" = ${tournamentId} AND "matchId" = ${input.data.matchId}
        FOR UPDATE
      `;
      const lockedMatch = lockedRows[0];
      if (!lockedMatch) throw new BadRequestException('This match is not registered in the tournament.');

      const existing = await tx.interSchoolResult.findUnique({
        where: {
          tournamentId_matchId_schoolId: {
            tournamentId,
            matchId: input.data.matchId,
            schoolId: input.data.schoolId,
          },
        },
      });
      if (existing) {
        if (existing.result !== input.data.result) {
          throw new ConflictException('This match result is already recorded with a different outcome.');
        }
        return tx.interSchoolStanding.findUnique({
          where: { tournamentId_schoolId: { tournamentId, schoolId: input.data.schoolId } },
        });
      }
      if (lockedMatch.status !== 'OPEN') throw new ConflictException('This match is already finalized.');
      try {
        await tx.interSchoolResult.create({
          data: {
            tournamentId,
            matchId: input.data.matchId,
            schoolId: input.data.schoolId,
            result: input.data.result,
          },
        });
      } catch (error) {
        if (!(error instanceof Prisma.PrismaClientKnownRequestError) || error.code !== 'P2002') throw error;
        const raced = await tx.interSchoolResult.findUnique({
          where: {
            tournamentId_matchId_schoolId: {
              tournamentId,
              matchId: input.data.matchId,
              schoolId: input.data.schoolId,
            },
          },
        });
        if (!raced) throw error;
        if (raced.result !== input.data.result) {
          throw new ConflictException('This match result is already recorded with a different outcome.');
        }
        return tx.interSchoolStanding.findUnique({
          where: { tournamentId_schoolId: { tournamentId, schoolId: input.data.schoolId } },
        });
      }

      const records = await tx.interSchoolResult.findMany({
        where: { tournamentId, matchId: input.data.matchId },
      });
      if (records.length < 2) {
        return tx.interSchoolStanding.findUnique({
          where: { tournamentId_schoolId: { tournamentId, schoolId: input.data.schoolId } },
        });
      }

      const schoolAResult = records.find((record) => record.schoolId === match.schoolAId)?.result;
      const schoolBResult = records.find((record) => record.schoolId === match.schoolBId)?.result;
      const complementary =
        (schoolAResult === 'win' && schoolBResult === 'loss')
        || (schoolAResult === 'loss' && schoolBResult === 'win')
        || (schoolAResult === 'draw' && schoolBResult === 'draw');
      if (!complementary) {
        throw new ConflictException('The two schools reported conflicting match outcomes.');
      }

      const schoolAScore = schoolAResult === 'win' ? 1 : schoolAResult === 'draw' ? 0.5 : 0;
      const schoolBScore = schoolBResult === 'win' ? 1 : schoolBResult === 'draw' ? 0.5 : 0;
      await tx.interSchoolStanding.update({
        where: { tournamentId_schoolId: { tournamentId, schoolId: match.schoolAId } },
        data: {
          points: { increment: schoolAScore },
          wins: schoolAResult === 'win' ? { increment: 1 } : undefined,
          draws: schoolAResult === 'draw' ? { increment: 1 } : undefined,
          losses: schoolAResult === 'loss' ? { increment: 1 } : undefined,
        },
      });
      await tx.interSchoolStanding.update({
        where: { tournamentId_schoolId: { tournamentId, schoolId: match.schoolBId } },
        data: {
          points: { increment: schoolBScore },
          wins: schoolBResult === 'win' ? { increment: 1 } : undefined,
          draws: schoolBResult === 'draw' ? { increment: 1 } : undefined,
          losses: schoolBResult === 'loss' ? { increment: 1 } : undefined,
        },
      });
      await tx.interSchoolMatch.update({
        where: { tournamentId_matchId: { tournamentId, matchId: input.data.matchId } },
        data: { status: 'FINISHED' },
      });
      return tx.interSchoolStanding.findUnique({
        where: { tournamentId_schoolId: { tournamentId, schoolId: input.data.schoolId } },
      });
    });
  }
}
