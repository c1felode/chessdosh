import { Controller, Get, ServiceUnavailableException } from '@nestjs/common';
import { DatabaseService } from './database.service';

@Controller('health')
export class HealthController {
  constructor(private readonly database: DatabaseService) {}

  @Get()
  check(): { status: 'ok' } {
    return { status: 'ok' };
  }

  @Get('database')
  async checkDatabase(): Promise<{ status: 'ok' }> {
    const client = this.database.client;
    try {
      await client.$queryRaw`SELECT 1`;
    } catch {
      throw new ServiceUnavailableException('Database connection is unavailable.');
    }
    return { status: 'ok' };
  }
}
