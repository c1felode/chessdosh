import { Body, Controller, Get, Param, Post, Req, UseGuards } from '@nestjs/common';
import { BearerGuard, type AuthenticatedRequest } from '../auth/bearer.guard';
import { parseInput } from '../parse-input';
import { homeworkInput, homeworkProgressInput } from './tier3-input';
import { Tier3Service } from './tier3.service';

@Controller('homework')
@UseGuards(BearerGuard)
export class HomeworkController {
  constructor(private readonly tier3: Tier3Service) {}

  @Post()
  create(@Req() request: AuthenticatedRequest, @Body() body: unknown) {
    return this.tier3.createHomework(request.userId, parseInput(homeworkInput, body, 'Invalid homework.'));
  }

  @Get()
  list(@Req() request: AuthenticatedRequest) {
    return this.tier3.listHomework(request.userId);
  }

  @Post(':id/progress')
  progress(@Req() request: AuthenticatedRequest, @Param('id') id: string, @Body() body: unknown) {
    return this.tier3.updateHomeworkProgress(
      request.userId,
      id,
      parseInput(homeworkProgressInput, body, 'Invalid homework progress.').completedId,
    );
  }
}

@Controller('tournaments')
@UseGuards(BearerGuard)
export class PlayoffController {
  constructor(private readonly tier3: Tier3Service) {}

  @Post(':id/playoff')
  create(@Req() request: AuthenticatedRequest, @Param('id') id: string) {
    return this.tier3.createPlayoff(request.userId, id);
  }

  @Get(':id/playoff')
  get(@Req() request: AuthenticatedRequest, @Param('id') id: string) {
    return this.tier3.getPlayoff(request.userId, id);
  }
}
