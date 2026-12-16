import { Body, Controller, Get, Param, Post, Req, UseGuards } from '@nestjs/common';
import { ThrottlerGuard } from '@nestjs/throttler';
import { BearerGuard, type AuthenticatedRequest } from '../auth/bearer.guard';
import { parseInput } from '../parse-input';
import { friendAcceptInput, friendRequestInput } from './friends-input';
import { FriendsService } from './friends.service';

@Controller('friends')
@UseGuards(BearerGuard)
export class FriendsController {
  constructor(private readonly friends: FriendsService) {}

  @Post('request')
  @UseGuards(ThrottlerGuard)
  request(@Req() request: AuthenticatedRequest, @Body() body: unknown) {
    const input = parseInput(friendRequestInput, body, 'Invalid friend request.');
    return this.friends.request(request.userId, input);
  }

  @Post(':id/accept')
  @UseGuards(ThrottlerGuard)
  accept(@Req() request: AuthenticatedRequest, @Param('id') requesterId: string) {
    const input = parseInput(friendAcceptInput, { userId: requesterId }, 'Invalid friend request.');
    return this.friends.accept(request.userId, input.userId);
  }

  @Get()
  list(@Req() request: AuthenticatedRequest) {
    return this.friends.list(request.userId);
  }

  @Get('incoming')
  incoming(@Req() request: AuthenticatedRequest) {
    return this.friends.incoming(request.userId);
  }
}
