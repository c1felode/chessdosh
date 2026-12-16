import { Controller, Get, Req, UseGuards } from '@nestjs/common';
import { BearerGuard } from '../auth/bearer.guard';
import type { AuthenticatedRequest } from '../auth/bearer.guard';
import { DatabaseService } from '../database.service';
import { ratedCategories, startingRating } from './game-results.service';

@Controller('ratings')
@UseGuards(BearerGuard)
export class RatingsController {
  constructor(private readonly database: DatabaseService) {}

  @Get('me')
  async me(@Req() request: AuthenticatedRequest) {
    const rows = await this.database.client.rating.findMany({
      where: { userId: request.userId, category: { in: [...ratedCategories] } },
      select: { category: true, value: true, games: true },
    });
    return ratedCategories.map((category) => rows.find((row) => row.category === category) ?? { category, value: startingRating, games: 0 });
  }
}
