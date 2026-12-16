import { Module } from '@nestjs/common';
import { JwtModule } from '@nestjs/jwt';
import { ThrottlerModule } from '@nestjs/throttler';
import { DatabaseModule } from '../database.module';
import { AuthController } from './auth.controller';
import { AuthService } from './auth.service';
import { BearerGuard } from './bearer.guard';

const issuer = 'chessdosh-api';
const audience = 'chessdosh-client';

@Module({
  imports: [
    DatabaseModule,
    JwtModule.register({
      secret: process.env.JWT_SECRET,
      signOptions: { algorithm: 'HS256', expiresIn: '12h', issuer, audience },
      verifyOptions: { algorithms: ['HS256'], issuer, audience },
    }),
    ThrottlerModule.forRoot([{ ttl: 60_000, limit: 20 }]),
  ],
  controllers: [AuthController],
  providers: [AuthService, BearerGuard],
  exports: [AuthService, BearerGuard],
})
export class AuthModule {}
