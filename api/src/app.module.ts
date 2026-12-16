import { Module } from '@nestjs/common';
import { AuthModule } from './auth/auth.module';
import { ClassesModule } from './classes/classes.module';
import { DatabaseModule } from './database.module';
import { GamesModule } from './games/games.module';
import { GambitsModule } from './gambits/gambits.module';
import { CoachModule } from './coach/coach.module';
import { TournamentsModule } from './tournaments/tournaments.module';
import { FriendsModule } from './friends/friends.module';
import { FairPlayModule } from './fairplay/fairplay.module';
import { LeaguesModule } from './leagues/leagues.module';
import { AcademyModule } from './academy/academy.module';
import { Tier3Module } from './tier3/tier3.module';
import { HealthController } from './health.controller';

@Module({ imports: [DatabaseModule, AuthModule, ClassesModule, GamesModule, GambitsModule, CoachModule, TournamentsModule, FriendsModule, FairPlayModule, LeaguesModule, AcademyModule, Tier3Module], controllers: [HealthController] })
export class AppModule {}
