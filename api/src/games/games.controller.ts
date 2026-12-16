import { Body, Controller, Get, Header, Param, ParseUUIDPipe, Post, Req, UseGuards } from '@nestjs/common';
import { ThrottlerGuard } from '@nestjs/throttler';
import { AuthService } from '../auth/auth.service';
import { BearerGuard } from '../auth/bearer.guard';
import type { AuthenticatedRequest } from '../auth/bearer.guard';
import { parseInput } from '../parse-input';
import { controlInput, timeControl } from './game-input';
import { GamesService } from './games.service';

@Controller('games')
@UseGuards(BearerGuard)
export class GamesController {
  constructor(private readonly games: GamesService, private readonly auth: AuthService) {}

  @Post()
  @UseGuards(ThrottlerGuard)
  async create(@Req() request: AuthenticatedRequest, @Body() body: unknown) {
    const { base, inc } = parseInput(controlInput, body, 'Invalid time control.');
    const control = timeControl(base, inc);
    const { id, username } = await this.auth.account(request.userId);
    return this.games.create({ id, username }, control);
  }

  @Get(':id')
  get(@Req() request: AuthenticatedRequest, @Param('id', ParseUUIDPipe) id: string) {
    return this.games.get(id, request.userId);
  }

  @Get(':id/pgn')
  @Header('Content-Type', 'application/x-chess-pgn; charset=utf-8')
  pgn(@Req() request: AuthenticatedRequest, @Param('id', ParseUUIDPipe) id: string) {
    return this.games.getPgn(id, request.userId);
  }
}
