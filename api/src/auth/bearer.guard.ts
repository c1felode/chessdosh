import { CanActivate, ExecutionContext, Injectable, UnauthorizedException } from '@nestjs/common';
import { AuthService } from './auth.service';

export interface AuthenticatedRequest {
  headers: { authorization?: string };
  userId: string;
}

@Injectable()
export class BearerGuard implements CanActivate {
  constructor(private readonly auth: AuthService) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<AuthenticatedRequest>();
    const token = /^Bearer (\S+)$/i.exec(request.headers.authorization ?? '')?.[1];
    if (!token) {
      throw new UnauthorizedException('A bearer access token is required.');
    }
    request.userId = await this.auth.verifyToken(token);
    return true;
  }
}
