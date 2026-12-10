import { UnauthorizedException } from '@nestjs/common';
import type { JwtService } from '@nestjs/jwt';
import type { PrismaService } from '../../../prisma/prisma.service.js';
import { JwtAuthGuard } from './jwt-auth.guard.js';
import { httpContext } from '../test-context.js';

const activeUser = {
  id: 7,
  email: 'staff@example.com',
  name: 'Staff',
  role: 'BRANCH_STAFF',
  branchId: 3,
  isActive: true,
};

function makeGuard(user: unknown, verify = vi.fn().mockResolvedValue({ sub: 7 })) {
  const jwt = { verifyAsync: verify } as unknown as JwtService;
  const prisma = {
    user: { findUnique: vi.fn().mockResolvedValue(user) },
  } as unknown as PrismaService;
  return new JwtAuthGuard(jwt, prisma);
}

describe('JwtAuthGuard', () => {
  it('rejects a request without a bearer token', async () => {
    const guard = makeGuard(activeUser);
    await expect(guard.canActivate(httpContext({ headers: {} }))).rejects.toThrow(
      UnauthorizedException,
    );
  });

  it('rejects an invalid or expired token', async () => {
    const guard = makeGuard(activeUser, vi.fn().mockRejectedValue(new Error('jwt expired')));
    await expect(
      guard.canActivate(httpContext({ headers: { authorization: 'Bearer bad' } })),
    ).rejects.toThrow(UnauthorizedException);
  });

  it('rejects a deactivated account even with a valid token', async () => {
    const guard = makeGuard({ ...activeUser, isActive: false });
    await expect(
      guard.canActivate(httpContext({ headers: { authorization: 'Bearer ok' } })),
    ).rejects.toThrow(UnauthorizedException);
  });

  it('puts the current role and branch from the database on the request', async () => {
    const guard = makeGuard(activeUser);
    const request: Record<string, unknown> = { headers: { authorization: 'Bearer ok' } };

    await expect(guard.canActivate(httpContext(request))).resolves.toBe(true);
    expect(request.user).toEqual({
      sub: 7,
      email: 'staff@example.com',
      name: 'Staff',
      role: 'BRANCH_STAFF',
      branchId: 3,
    });
  });
});
