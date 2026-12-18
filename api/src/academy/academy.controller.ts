import { BadRequestException, Controller, ForbiddenException, Get, Param, Post, Body, Req, UseGuards } from '@nestjs/common';
import lessons from './lessons.json';
import { Chess } from 'chess.js';
import { z } from 'zod';
import { AuthService } from '../auth/auth.service';
import { BearerGuard, type AuthenticatedRequest } from '../auth/bearer.guard';
import { DatabaseService } from '../database.service';
import { parseInput } from '../parse-input';

const puzzleInput = z.strictObject({
  title: z.string().trim().min(1).max(80),
  fen: z.string().trim().min(1).max(120),
  rating: z.number().int().min(100).max(3000),
  solution: z.array(z.string().trim().min(1).max(12)).min(1).max(8),
});
const puzzleFields = { id: true, title: true, fen: true, rating: true } as const;

@Controller()
export class AcademyController {
  constructor(private readonly db: DatabaseService, private readonly auth: AuthService) {}
  @Get('academy/lessons')
  lessonList() {
    return lessons;
  }

  @Get('academy/lessons/:id')
  lesson(@Param('id') id: string) {
    return lessons.find((lesson) => lesson.id === id) ?? null;
  }

  @Get('puzzles')
  puzzleList() {
    return this.db.client.puzzle.findMany({ select: puzzleFields, orderBy: [{ rating: 'asc' }, { id: 'asc' }] });
  }

  @Post('puzzles')
  @UseGuards(BearerGuard)
  async publishPuzzle(@Req() request: AuthenticatedRequest, @Body() body: unknown) {
    const account = await this.auth.account(request.userId);
    if (account.role !== 'ADMIN') throw new ForbiddenException('Only admins can publish puzzles.');
    const input = parseInput(puzzleInput, body, 'Invalid puzzle.');
    let solution: string[];
    try {
      solution = input.solution.map((move) => new Chess(input.fen).move(move).san);
    } catch {
      throw new BadRequestException('The position and accepted moves must be legal.');
    }
    return this.db.client.puzzle.create({ data: { ...input, solution }, select: puzzleFields });
  }

  @Post('puzzles/:id/solve')
  async solve(@Param('id') id: string, @Body() body: { move?: string }) {
    const puzzle = await this.db.client.puzzle.findUnique({ where: { id } });
    if (!puzzle) return { found: false, correct: false };
    const chess = new Chess(puzzle.fen);
    let san = '';
    try {
      san = chess.move(body?.move ?? '').san;
    } catch {
      return { found: true, correct: false };
    }
    const normalized = san.replace(/[+#]$/, '');
    const accepted = puzzle.solution.some((solution) =>
      solution.replace(/[+#]$/, '') === normalized,
    );
    return { found: true, correct: accepted };
  }
}
