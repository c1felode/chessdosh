import { Module } from '@nestjs/common';
import { AcademyController } from './academy.controller';
import { AuthModule } from '../auth/auth.module';
import { DatabaseModule } from '../database.module';

@Module({ imports: [AuthModule, DatabaseModule], controllers: [AcademyController] })
export class AcademyModule {}
