import { Module } from '@nestjs/common';
import { AuthModule } from './auth/auth.module';
import { ClassesModule } from './classes/classes.module';
import { DatabaseModule } from './database.module';
import { GamesModule } from './games/games.module';
import { HealthController } from './health.controller';

@Module({ imports: [DatabaseModule, AuthModule, ClassesModule, GamesModule], controllers: [HealthController] })
export class AppModule {}
