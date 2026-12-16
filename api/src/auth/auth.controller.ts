import { Body, Controller, Get, HttpCode, Post, Req, UseGuards } from '@nestjs/common';
import { Throttle, ThrottlerGuard } from '@nestjs/throttler';
import { parseInput } from '../parse-input';
import { loginInput, registerInput } from './auth-input';
import { AuthService } from './auth.service';
import { BearerGuard } from './bearer.guard';
import type { AuthenticatedRequest } from './bearer.guard';

@Controller()
export class AuthController {
  constructor(private readonly auth: AuthService) {}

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
}
