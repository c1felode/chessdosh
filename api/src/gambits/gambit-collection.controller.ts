import { Controller, Get, Req, UseGuards } from '@nestjs/common';
import { BearerGuard, type AuthenticatedRequest } from '../auth/bearer.guard';
import { DatabaseService } from '../database.service';

@Controller('me/gambits')
@UseGuards(BearerGuard)
export class GambitCollectionController {
  constructor(private readonly database: DatabaseService) {}

  @Get()
  async collection(@Req() request: AuthenticatedRequest) {
    const rows = await this.database.client.gambitSeen.findMany({
      where: { userId: request.userId },
      orderBy: [{ count: 'desc' }, { gambit: 'asc' }],
    });
    return {
      found: rows.length,
      totalCatalog: 14,
      badges: rows.length >= 20
        ? ['five-gambits', 'twenty-gambits', 'king-style']
        : rows.length >= 5
          ? ['five-gambits']
          : [],
      gambits: rows,
    };
  }
}
