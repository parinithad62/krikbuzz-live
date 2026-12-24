import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { Request } from 'express';
import { Role } from '@prisma/client';
import { AuthService } from './auth.service';
import type { AuthUser } from './auth.types';
import { ROLES_KEY } from './roles.decorator';

export type AuthedRequest = Request & { user?: AuthUser };

// Checks "Authorization: Bearer <token>" and, if @Roles(...) is on the route,
// that the user has one of those roles. Roles are checked on the server only.
@Injectable()
export class AuthGuard implements CanActivate {
  constructor(
    private readonly auth: AuthService,
    private readonly reflector: Reflector,
  ) {}

  canActivate(context: ExecutionContext): boolean {
    const request = context.switchToHttp().getRequest<AuthedRequest>();
    const header = request.headers.authorization;
    const token = header?.startsWith('Bearer ') ? header.slice(7) : null;
    const user = token ? this.auth.verifyToken(token) : null;
    if (!user) throw new UnauthorizedException('Login required');
    request.user = user;

    const required = this.reflector.getAllAndOverride<Role[] | undefined>(
      ROLES_KEY,
      [context.getHandler(), context.getClass()],
    );
    if (required && !required.includes(user.role)) {
      throw new ForbiddenException('Not allowed for your role');
    }
    return true;
  }
}
