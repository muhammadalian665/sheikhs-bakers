
import {
  CanActivate,
  ExecutionContext,
  Injectable,
  UnauthorizedException,
  ForbiddenException,
} from '@nestjs/common';

import { UserRole } from '../../../generated/prisma/enums.js';

@Injectable()
export class BranchAccessGuard implements CanActivate {
  canActivate(context: ExecutionContext): boolean {
    const request = context.switchToHttp().getRequest();
    const user = request.user;

    if (!user) {
      throw new UnauthorizedException('User not authenticated');
    }

    if (
      user.role === UserRole.ADMIN ||
      user.role === UserRole.SUPER_DEV
    ) {
      return true;
    }

    if (
      user.role === UserRole.BRANCH_STAFF ||
      user.role === UserRole.BRANCH_MANAGER
    ) {
      if (user.branchId === null || user.branchId === undefined) {
        throw new ForbiddenException('No branch assigned to this user');
      }

      return true;
    }

    throw new ForbiddenException('Insufficient permissions');
  }
}
