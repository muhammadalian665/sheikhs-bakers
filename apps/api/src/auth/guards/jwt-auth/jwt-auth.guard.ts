import {
  CanActivate,
  ExecutionContext,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { PrismaService } from '../../../prisma/prisma.service.js';
import type { AuthUser } from '../../../common/auth-user.js';

@Injectable()
export class JwtAuthGuard implements CanActivate {
  constructor(
    private readonly jwtService: JwtService,
    private readonly prisma: PrismaService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest();
    const authHeader: unknown = request.headers.authorization;

    if (typeof authHeader !== 'string' || !authHeader.startsWith('Bearer ')) {
      throw new UnauthorizedException('Access token is missing');
    }

    let payload: { sub?: number; iat?: number };
    try {
      payload = await this.jwtService.verifyAsync(authHeader.slice(7));
    } catch {
      throw new UnauthorizedException('Invalid or expired token');
    }

    // Re-read role, branch and status so deactivation and role/branch
    // changes apply immediately rather than when the token expires.
    const user = payload.sub
      ? await this.prisma.user.findUnique({
          where: { id: payload.sub },
          select: {
            id: true,
            email: true,
            name: true,
            role: true,
            branchId: true,
            isActive: true,
            passwordChangedAt: true,
          },
        })
      : null;

    // After a password reset, sessions started before it are refused.
    const issuedBeforeReset =
      !!user?.passwordChangedAt &&
      typeof payload.iat === 'number' &&
      payload.iat < Math.floor(user.passwordChangedAt.getTime() / 1000);

    if (!user || !user.isActive || issuedBeforeReset) {
      throw new UnauthorizedException('Your session is no longer valid');
    }

    const authUser: AuthUser = {
      sub: user.id,
      email: user.email,
      name: user.name,
      role: user.role,
      branchId: user.branchId,
    };
    request.user = authUser;
    return true;
  }
}
