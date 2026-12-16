import { Injectable, OnModuleDestroy, ServiceUnavailableException } from '@nestjs/common';
import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from './generated/prisma/client';

@Injectable()
export class DatabaseService implements OnModuleDestroy {
  private readonly prisma?: PrismaClient;

  constructor() {
    if (process.env.DATABASE_URL) {
      const adapter = new PrismaPg({
        connectionString: process.env.DATABASE_URL,
        connectionTimeoutMillis: 3000,
        query_timeout: 3000,
      });
      this.prisma = new PrismaClient({ adapter });
    }
  }

  get client(): PrismaClient {
    if (!this.prisma) {
      throw new ServiceUnavailableException('Database connection is not configured.');
    }
    return this.prisma;
  }

  async onModuleDestroy(): Promise<void> {
    await this.prisma?.$disconnect();
  }
}
