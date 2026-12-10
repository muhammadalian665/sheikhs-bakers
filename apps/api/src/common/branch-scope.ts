import { ForbiddenException } from '@nestjs/common';
import { UserRole } from '../generated/prisma/enums.js';
import type { AuthUser } from './auth-user.js';

export const STAFF_ROLES = [
  UserRole.BRANCH_STAFF,
  UserRole.BRANCH_MANAGER,
  UserRole.ADMIN,
  UserRole.SUPER_DEV,
] as const;

export function isAdmin(user: AuthUser): boolean {
  return user.role === UserRole.ADMIN || user.role === UserRole.SUPER_DEV;
}

/**
 * ADR-3: branch staff are always limited to the branch in their account,
 * whatever the request asks for. Admins may pick a branch or see all
 * (`undefined`).
 */
export function scopeBranch(
  user: AuthUser,
  requestedBranchId?: number,
): number | undefined {
  if (isAdmin(user)) return requestedBranchId;

  if (user.branchId === null) {
    throw new ForbiddenException('No branch assigned to this user');
  }
  return user.branchId;
}
