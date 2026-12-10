import { ForbiddenException } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { RolesGuard } from './roles.guard.js';
import { httpContext } from '../test-context.js';

function guardRequiring(roles: string[] | undefined) {
  const reflector = { getAllAndOverride: vi.fn().mockReturnValue(roles) };
  return new RolesGuard(reflector as unknown as Reflector);
}

describe('RolesGuard', () => {
  it('allows any signed-in user when the route names no roles', () => {
    const guard = guardRequiring(undefined);
    expect(guard.canActivate(httpContext({ user: { role: 'CUSTOMER' } }))).toBe(true);
  });

  it('allows a user whose role is listed', () => {
    const guard = guardRequiring(['ADMIN', 'SUPER_DEV']);
    expect(guard.canActivate(httpContext({ user: { role: 'ADMIN' } }))).toBe(true);
  });

  it('rejects a user whose role is not listed', () => {
    const guard = guardRequiring(['ADMIN']);
    expect(() => guard.canActivate(httpContext({ user: { role: 'BRANCH_STAFF' } }))).toThrow(
      ForbiddenException,
    );
  });

  it('rejects a request with no user', () => {
    const guard = guardRequiring(['CUSTOMER']);
    expect(() => guard.canActivate(httpContext({}))).toThrow(ForbiddenException);
  });
});
