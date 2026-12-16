import { Module } from '@nestjs/common';
import { GambitsController } from './gambits.controller';
import { AuthModule } from '../auth/auth.module';
import { DatabaseModule } from '../database.module';
import { GambitCollectionController } from './gambit-collection.controller';

@Module({ imports: [AuthModule, DatabaseModule], controllers: [GambitsController, GambitCollectionController] })
export class GambitsModule {}
