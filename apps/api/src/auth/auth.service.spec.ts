import { ConflictException, UnauthorizedException } from '@nestjs/common';
import type { JwtService } from '@nestjs/jwt';
import * as bcrypt from 'bcryptjs';
import type { PrismaService } from '../prisma/prisma.service.js';
import type { AuditService } from '../audit/audit.service.js';
import { AuthService } from './auth.service.js';
import type { NotificationsService } from '../notifications/notifications.service.js';

function setup(existingUser: unknown = null) {
  const prisma = {
    user: {
      findUnique: vi.fn().mockResolvedValue(existingUser),
      create: vi.fn().mockImplementation(({ data }) => ({ id: 1, ...data })),
    },
  };
  const jwt = { signAsync: vi.fn().mockResolvedValue('signed-token') };
  const audit = { log: vi.fn().mockResolvedValue(undefined) };
  const notifications = { enqueue: vi.fn().mockResolvedValue(undefined) };
  const service = new AuthService(
    prisma as unknown as PrismaService,
    jwt as unknown as JwtService,
    audit as unknown as AuditService,
    notifications as unknown as NotificationsService,
  );
  return { service, prisma, jwt, audit };
}

const signup = {
  name: 'Ayesha',
  email: 'ayesha@example.com',
  password: 'correct-horse',
  phone: '03001234567',
};

describe('AuthService', () => {
  it('refuses a second account with the same email', async () => {
    const { service } = setup({ id: 1 });
    await expect(service.signup(signup)).rejects.toThrow(ConflictException);
  });

  it('stores a hashed password, never the plain one', async () => {
    const { service, prisma } = setup();
    await service.signup(signup);
    const stored = prisma.user.create.mock.calls[0][0].data.password;
    expect(stored).not.toBe(signup.password);
    expect(await bcrypt.compare(signup.password, stored)).toBe(true);
  });

  describe('login', () => {
    const hash = bcrypt.hashSync('correct-horse', 4);
    const user = {
      id: 5,
      name: 'Ayesha',
      email: 'ayesha@example.com',
      phone: '03001234567',
      password: hash,
      role: 'CUSTOMER',
      branchId: null,
      isActive: true,
    };

    it('returns a token for valid credentials and audits the login', async () => {
      const { service, audit } = setup(user);
      const result = await service.login({ email: user.email, password: 'correct-horse' });
      expect(result.accessToken).toBe('signed-token');
      expect(result.user).not.toHaveProperty('password');
      expect(audit.log).toHaveBeenCalledWith(expect.objectContaining({ action: 'LOGIN' }));
    });

    it('rejects a wrong password with a generic message', async () => {
      const { service, audit } = setup(user);
      await expect(service.login({ email: user.email, password: 'wrong' })).rejects.toThrow(
        'Invalid email or password',
      );
      expect(audit.log).toHaveBeenCalledWith(expect.objectContaining({ action: 'LOGIN_FAILED' }));
    });

    it('rejects an unknown email with the same message', async () => {
      const { service } = setup(null);
      await expect(
        service.login({ email: 'nobody@example.com', password: 'whatever' }),
      ).rejects.toThrow('Invalid email or password');
    });

    it('rejects a deactivated account', async () => {
      const { service, jwt } = setup({ ...user, isActive: false });
      await expect(
        service.login({ email: user.email, password: 'correct-horse' }),
      ).rejects.toThrow(UnauthorizedException);
      expect(jwt.signAsync).not.toHaveBeenCalled();
    });
  });
});
