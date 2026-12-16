import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { DatabaseModule } from '../database.module';
import { GameResultsService } from './game-results.service';
import { GamesController } from './games.controller';
import { GamesGateway } from './games.gateway';
import { GamesService } from './games.service';
import { MatchmakingService } from './matchmaking.service';
import { RatingsController } from './ratings.controller';

@Module({
  imports: [AuthModule, DatabaseModule],
  controllers: [GamesController, RatingsController],
  providers: [GameResultsService, GamesService, MatchmakingService, GamesGateway],
})
export class GamesModule {}
