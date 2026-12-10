import { createParamDecorator, ExecutionContext } from '@nestjs/common';
import type { UserRole } from '../generated/prisma/enums.js';

/**
 * The signed-in user placed on `request.user` by JwtAuthGuard.
 * Role and branch are re-read from the database on every request, so a
 * deactivated account or a changed branch takes effect immediately.
 */
export interface AuthUser {
  sub: number;
  email: string;
  name: string;
  role: UserRole;
  branchId: number | null;
}

/** `@CurrentUser() user: AuthUser` instead of `@Req() request: any`. */
export const CurrentUser = createParamDecorator(
  (_data: unknown, ctx: ExecutionContext): AuthUser =>
    ctx.switchToHttp().getRequest().user,
);

/** Client IP for audit logs. */
export const ClientIp = createParamDecorator(
  (_data: unknown, ctx: ExecutionContext): string | undefined =>
    ctx.switchToHttp().getRequest().ip,
);
