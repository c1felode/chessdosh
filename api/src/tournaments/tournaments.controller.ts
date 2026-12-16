import { Body, Controller, Get, Param, Post, Req, UseGuards } from '@nestjs/common';
import { ThrottlerGuard } from '@nestjs/throttler';
import { BearerGuard, type AuthenticatedRequest } from '../auth/bearer.guard';
import { parseInput } from '../parse-input';
import { createTournamentInput } from './tournament-input';
import { TournamentsService } from './tournaments.service';

@Controller('tournaments')
@UseGuards(BearerGuard)
export class TournamentsController {
  constructor(private readonly tournaments: TournamentsService) {}

  @Post()
  @UseGuards(ThrottlerGuard)
  create(@Req() request: AuthenticatedRequest, @Body() body: unknown) {
    const input = parseInput(createTournamentInput, body, 'Invalid tournament details.');
    return this.tournaments.create(request.userId, input);
  }

  @Get()
  list(@Req() request: AuthenticatedRequest) {
    return this.tournaments.list(request.userId);
  }

  @Get(':id')
  get(@Req() request: AuthenticatedRequest, @Param('id') id: string) {
    return this.tournaments.get(request.userId, id);
  }

  @Post(':id/join')
  @UseGuards(ThrottlerGuard)
  join(@Req() request: AuthenticatedRequest, @Param('id') id: string) {
    return this.tournaments.join(request.userId, id);
  }

  @Post(':id/start')
  @UseGuards(ThrottlerGuard)
  start(@Req() request: AuthenticatedRequest, @Param('id') id: string) {
    return this.tournaments.start(request.userId, id);
  }

  @Post(':id/next-round')
  @UseGuards(ThrottlerGuard)
  nextRound(@Req() request: AuthenticatedRequest, @Param('id') id: string) {
    return this.tournaments.nextRound(request.userId, id);
  }

  @Get(':id/standings')
  standings(@Req() request: AuthenticatedRequest, @Param('id') id: string) {
    return this.requireVisible(request.userId, id).then(() => this.tournaments.standings(id));
  }

  private async requireVisible(userId: string, id: string) {
    await this.tournaments.get(userId, id);
  }
}
