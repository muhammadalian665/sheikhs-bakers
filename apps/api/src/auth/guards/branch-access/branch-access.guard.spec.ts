import { ForbiddenException, UnauthorizedException } from '@nestjs/common';
import { BranchAccessGuard } from './branch-access.guard.js';
import { httpContext } from '../test-context.js';

describe('BranchAccessGuard', () => {
  const guard = new BranchAccessGuard();

  it('allows admins without a branch', () => {
    expect(guard.canActivate(httpContext({ user: { role: 'ADMIN', branchId: null } }))).toBe(true);
  });

  it('allows staff with an assigned branch', () => {
    expect(
      guard.canActivate(httpContext({ user: { role: 'BRANCH_STAFF', branchId: 2 } })),
    ).toBe(true);
  });

  it('rejects staff with no branch assigned', () => {
    expect(() =>
      guard.canActivate(httpContext({ user: { role: 'BRANCH_MANAGER', branchId: null } })),
    ).toThrow(ForbiddenException);
  });

  it('rejects customers', () => {
    expect(() =>
      guard.canActivate(httpContext({ user: { role: 'CUSTOMER', branchId: null } })),
    ).toThrow(ForbiddenException);
  });

  it('rejects unauthenticated requests', () => {
    expect(() => guard.canActivate(httpContext({}))).toThrow(UnauthorizedException);
  });
});
