import { Body, Controller, Get, Param, Post, Req, UseGuards } from '@nestjs/common';
import { BearerGuard, type AuthenticatedRequest } from '../auth/bearer.guard';
import { parseInput } from '../parse-input';
import { boardScanInput, interSchoolInput, interSchoolMatchInput, schoolInput, telegramLinkInput, telegramVerifyInput } from './tier3-rest-input';
import { Tier3ExtendedService } from './tier3-extended.service';

@Controller('telegram')
@UseGuards(BearerGuard)
export class TelegramController {
  constructor(private readonly tier3: Tier3ExtendedService) {}

  @Post('link')
  link(@Req() request: AuthenticatedRequest, @Body() body: unknown) {
    return this.tier3.linkTelegram(request.userId, parseInput(telegramLinkInput, body, 'Invalid Telegram link.'));
  }

  @Post('notify-tournament/:id')
  notify(@Req() request: AuthenticatedRequest, @Param('id') tournamentId: string) {
    return this.tier3.notifyTournament(request.userId, tournamentId);
  }

  @Post('verify')
  verify(@Req() request: AuthenticatedRequest, @Body() body: unknown) {
    return this.tier3.verifyTelegram(request.userId, parseInput(telegramVerifyInput, body, 'Invalid Telegram verification.'));
  }
}

@Controller('boards')
@UseGuards(BearerGuard)
export class BoardScanController {
  constructor(private readonly tier3: Tier3ExtendedService) {}

  @Post('scan')
  scan(@Req() request: AuthenticatedRequest, @Body() body: unknown) {
    return this.tier3.scanBoard(request.userId, parseInput(boardScanInput, body, 'Invalid board scan.'));
  }
}

@Controller('schools')
@UseGuards(BearerGuard)
export class SchoolController {
  constructor(private readonly tier3: Tier3ExtendedService) {}

  @Post()
  createSchool(@Req() request: AuthenticatedRequest, @Body() body: unknown) {
    return this.tier3.createSchool(request.userId, parseInput(schoolInput, body, 'Invalid school.'));
  }

  @Get()
  listSchools() {
    return this.tier3.listSchools();
  }

  @Post('tournaments')
  createTournament(@Req() request: AuthenticatedRequest, @Body() body: unknown) {
    return this.tier3.createInterSchoolTournament(
      request.userId,
      parseInput(interSchoolInput, body, 'Invalid inter-school tournament.'),
    );
  }

  @Get('tournaments')
  listTournaments() {
    return this.tier3.listInterSchoolTournaments();
  }

  @Get('tournaments/:id/standings')
  standings(@Param('id') id: string) {
    return this.tier3.interSchoolStandings(id);
  }

  @Post('tournaments/:id/result')
  recordResult(
    @Req() request: AuthenticatedRequest,
    @Param('id') tournamentId: string,
    @Body() body: unknown,
  ) {
    return this.tier3.recordInterSchoolResult(request.userId, tournamentId, body);
  }

  @Post('tournaments/:id/matches')
  createMatch(
    @Req() request: AuthenticatedRequest,
    @Param('id') tournamentId: string,
    @Body() body: unknown,
  ) {
    return this.tier3.createInterSchoolMatch(
      request.userId,
      tournamentId,
      parseInput(interSchoolMatchInput, body, 'Invalid inter-school match.'),
    );
  }
}
