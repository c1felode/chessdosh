import { Body, Controller, Get, HttpCode, Post, Put, Req, UseGuards } from '@nestjs/common';
import { z } from 'zod';
import { Throttle, ThrottlerGuard } from '@nestjs/throttler';
import { parseInput } from '../parse-input';
import { loginInput, registerInput } from './auth-input';
import { AuthService } from './auth.service';
import { BearerGuard } from './bearer.guard';
import type { AuthenticatedRequest } from './bearer.guard';
import { DatabaseService } from '../database.service';

const appearance = z.object({
  board: z.enum(['green','blue','brown','grey','beige','red','purple','night','oak','stone','marble','metal']),
  pieces: z.enum(['classic','volume','outline','cartoon','wood','neon']),
  preset: z.enum(['','classic','school','night','wood']),
  coords: z.enum(['inside','outside','off']),
  motion: z.enum(['both','click','drag']),
  last: z.boolean(),
  legal: z.boolean(),
});

@Controller()
export class AuthController {
  constructor(private readonly auth: AuthService, private readonly db: DatabaseService) {}

  @Post('auth/register')
  @UseGuards(ThrottlerGuard)
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  register(@Body() body: unknown) {
    return this.auth.register(parseInput(registerInput, body, 'Invalid account details.'));
  }

  @Post('auth/login')
  @HttpCode(200)
  @UseGuards(ThrottlerGuard)
  login(@Body() body: unknown) {
    return this.auth.login(parseInput(loginInput, body, 'Invalid account details.'));
  }

  @Get('me')
  @UseGuards(BearerGuard)
  me(@Req() request: AuthenticatedRequest) {
    return this.auth.account(request.userId);
  }

  @Get('me/settings')
  @UseGuards(BearerGuard)
  async settings(@Req() request: AuthenticatedRequest) {
    const row = await this.db.client.userSettings.findUnique({ where: { userId: request.userId } });
    if (!row) return { settings: null };
    const result = appearance.safeParse(row.data);
    return { settings: result.success ? result.data : null };
  }

  @Put('me/settings')
  @UseGuards(BearerGuard)
  async saveSettings(@Req() request: AuthenticatedRequest, @Body() body: unknown) {
    const settings = parseInput(appearance, body, 'Invalid appearance settings.');
    const userId = request.userId;
    await this.db.client.userSettings.upsert({ where: { userId }, create: { userId, data: settings }, update: { data: settings } });
    return { settings };
  }
}
