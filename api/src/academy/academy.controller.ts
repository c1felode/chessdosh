import { Controller, Get, Param, Post, Body } from '@nestjs/common';
import lessons from './lessons.json';
import puzzles from './puzzles.json';
import { Chess } from 'chess.js';

@Controller()
export class AcademyController {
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
    return puzzles.map(({ id, fen, rating }) => ({ id, fen, rating }));
  }

  @Post('puzzles/:id/solve')
  solve(@Param('id') id: string, @Body() body: { move?: string }) {
    const puzzle = puzzles.find((item) => item.id === id);
    if (!puzzle) return { found: false, correct: false };
    const chess = new Chess(puzzle.fen);
    let san = '';
    try {
      san = chess.move(body.move ?? '').san;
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
