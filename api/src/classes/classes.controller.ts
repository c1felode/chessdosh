import { Body, Controller, Get, HttpCode, Param, Post, Req, UseGuards } from '@nestjs/common';
import { ThrottlerGuard } from '@nestjs/throttler';
import { z } from 'zod';
import { BearerGuard } from '../auth/bearer.guard';
import type { AuthenticatedRequest } from '../auth/bearer.guard';
import { parseInput } from '../parse-input';
import { ClassesService } from './classes.service';
import { inviteCodePattern } from './invite-code';

const createClassInput = z.strictObject({
  name: z.string().trim().min(1).max(60).refine((value) => !/\p{Cc}/u.test(value)),
});

const joinClassInput = z.strictObject({
  code: z.string().trim().toUpperCase().regex(inviteCodePattern),
});

@Controller('classes')
@UseGuards(BearerGuard)
export class ClassesController {
  constructor(private readonly classes: ClassesService) {}

  @Post()
  @UseGuards(ThrottlerGuard)
  create(@Req() request: AuthenticatedRequest, @Body() body: unknown) {
    const { name } = parseInput(createClassInput, body, 'Invalid class name.');
    return this.classes.create(request.userId, name);
  }

  @Post('join')
  @HttpCode(200)
  @UseGuards(ThrottlerGuard)
  join(@Req() request: AuthenticatedRequest, @Body() body: unknown) {
    const { code } = parseInput(joinClassInput, body, 'Invalid class invite code.');
    return this.classes.join(request.userId, code);
  }

  @Get()
  list(@Req() request: AuthenticatedRequest) {
    return this.classes.list(request.userId);
  }

  @Get(':id')
  get(@Req() request: AuthenticatedRequest, @Param('id') id: string) {
    return this.classes.get(request.userId, id);
  }

  @Get(':id/members')
  members(@Req() request: AuthenticatedRequest, @Param('id') id: string) {
    return this.classes.members(request.userId, id);
  }
}
