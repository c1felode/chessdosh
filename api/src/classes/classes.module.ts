import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { DatabaseModule } from '../database.module';
import { ClassesController } from './classes.controller';
import { ClassesService } from './classes.service';

@Module({ imports: [AuthModule, DatabaseModule], controllers: [ClassesController], providers: [ClassesService], exports: [ClassesService] })
export class ClassesModule {}
