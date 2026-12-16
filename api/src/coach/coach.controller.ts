import { Body, Controller, Post, Req, UseGuards } from '@nestjs/common';
import { ThrottlerGuard } from '@nestjs/throttler';
import { BearerGuard, AuthenticatedRequest } from '../auth/bearer.guard';
import { parseInput } from '../parse-input';
import { coachExplainInput } from './coach-input';
import { CoachService } from './coach.service';

@Controller('coach')
@UseGuards(BearerGuard)
export class CoachController {
  constructor(private readonly coach: CoachService) {}

  @Post('explain')
  @UseGuards(ThrottlerGuard)
  explain(@Req() request: AuthenticatedRequest, @Body() body: unknown) {
    const input = parseInput(coachExplainInput, body, 'Invalid coach explanation request.');
    return this.coach.explain(input, request.userId);
  }
}
