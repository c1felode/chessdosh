import { Body, Controller, Get, Param, Post, Req, UseGuards } from '@nestjs/common';
import { ThrottlerGuard } from '@nestjs/throttler';
import { BearerGuard, type AuthenticatedRequest } from '../auth/bearer.guard';
import { parseInput } from '../parse-input';
import { createLeagueInput } from './leagues-input';
import { LeaguesService } from './leagues.service';

@Controller('leagues')
@UseGuards(BearerGuard)
export class LeaguesController {
  constructor(private readonly leagues: LeaguesService) {}

  @Get()
  list(@Req() request: AuthenticatedRequest) {
    return this.leagues.list(request.userId);
  }

  @Post()
  @UseGuards(ThrottlerGuard)
  create(@Req() request: AuthenticatedRequest, @Body() body: unknown) {
    return this.leagues.create(request.userId, parseInput(createLeagueInput, body, 'Invalid league.'));
  }

  @Post(':id/join')
  join(@Req() request: AuthenticatedRequest, @Param('id') id: string) {
    return this.leagues.join(request.userId, id);
  }

  @Get(':id/standings')
  standings(@Req() request: AuthenticatedRequest, @Param('id') id: string) {
    return this.leagues.standings(request.userId, id);
  }
}
