import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { DatabaseModule } from '../database.module';
import { GamesModule } from '../games/games.module';
import { CoachController } from './coach.controller';
import { CoachService } from './coach.service';

@Module({
  imports: [AuthModule, DatabaseModule, GamesModule],
  controllers: [CoachController],
  providers: [CoachService],
})
export class CoachModule {}
