import { createParamDecorator, ExecutionContext } from '@nestjs/common';
import type { AuthedRequest } from './auth.guard';
import { AuthUser } from './auth.types';

// Usage: someRoute(@CurrentUser() user: AuthUser). Only on routes with AuthGuard.
export const CurrentUser = createParamDecorator(
  (_data: unknown, ctx: ExecutionContext): AuthUser =>
    ctx.switchToHttp().getRequest<AuthedRequest>().user as AuthUser,
);
