import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { ClassesModule } from '../classes/classes.module';
import { DatabaseModule } from '../database.module';
import { GamesModule } from '../games/games.module';
import { FairPlayController, ClassFairPlayController } from './fairplay.controller';
import { FairPlayService } from './fairplay.service';

@Module({
  imports: [AuthModule, ClassesModule, DatabaseModule, GamesModule],
  controllers: [FairPlayController, ClassFairPlayController],
  providers: [FairPlayService],
})
export class FairPlayModule {}
