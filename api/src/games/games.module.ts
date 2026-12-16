import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { DatabaseModule } from '../database.module';
import { GameResultsService } from './game-results.service';
import { GamesController } from './games.controller';
import { GamesGateway } from './games.gateway';
import { GamesService } from './games.service';
import { MatchmakingService } from './matchmaking.service';
import { ClassesModule } from '../classes/classes.module';
import { FriendsModule } from '../friends/friends.module';
import { RatingsController } from './ratings.controller';

@Module({
  imports: [AuthModule, DatabaseModule, ClassesModule, FriendsModule],
  controllers: [GamesController, RatingsController],
  providers: [GameResultsService, GamesService, MatchmakingService, GamesGateway],
  exports: [GamesService],
})
export class GamesModule {}
