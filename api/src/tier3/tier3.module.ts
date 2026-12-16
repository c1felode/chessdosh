import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { ClassesModule } from '../classes/classes.module';
import { DatabaseModule } from '../database.module';
import { HomeworkController, PlayoffController } from './tier3.controller';
import { Tier3Service } from './tier3.service';
import { Tier3ExtendedService } from './tier3-extended.service';
import { BoardScanController, SchoolController, TelegramController } from './tier3-extended.controller';

@Module({
  imports: [AuthModule, ClassesModule, DatabaseModule],
  controllers: [HomeworkController, PlayoffController, TelegramController, BoardScanController, SchoolController],
  providers: [Tier3Service, Tier3ExtendedService],
})
export class Tier3Module {}
