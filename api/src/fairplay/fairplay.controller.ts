import { Body, Controller, Get, Param, Post, Req, UseGuards } from '@nestjs/common';
import { ThrottlerGuard } from '@nestjs/throttler';
import { BearerGuard, type AuthenticatedRequest } from '../auth/bearer.guard';
import { parseInput } from '../parse-input';
import { fairPlayReportInput } from './fairplay-input';
import { FairPlayService } from './fairplay.service';

@Controller('fairplay')
@UseGuards(BearerGuard)
export class FairPlayController {
  constructor(private readonly fairPlay: FairPlayService) {}

  @Post('report')
  @UseGuards(ThrottlerGuard)
  report(@Req() request: AuthenticatedRequest, @Body() body: unknown) {
    const input = parseInput(fairPlayReportInput, body, 'Invalid fair-play report.');
    return this.fairPlay.report(request.userId, input);
  }
}

@Controller('classes')
@UseGuards(BearerGuard)
export class ClassFairPlayController {
  constructor(private readonly fairPlay: FairPlayService) {}

  @Get(':id/flags')
  flags(@Req() request: AuthenticatedRequest, @Param('id') id: string) {
    return this.fairPlay.classFlags(request.userId, id);
  }
}
