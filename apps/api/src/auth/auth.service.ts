import {
  BadRequestException,
  ConflictException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { createHash, randomBytes } from 'node:crypto';
import { JwtService } from '@nestjs/jwt';
import * as bcrypt from 'bcryptjs';
import { PrismaService } from '../prisma/prisma.service.js';
import { AuditService } from '../audit/audit.service.js';
import { isUniqueViolation } from '../common/prisma-errors.js';
import { SignupDto } from './dto/signup.dto.js';
import { LoginDto } from './dto/login.dto.js';
import { UpdateProfileDto } from './dto/update-profile.dto.js';
import {
  NotificationsService,
  passwordResetEmail,
  type OutgoingEmail,
} from '../notifications/notifications.service.js';
import type { Prisma } from '../generated/prisma/client.js';
import { env } from '../config/env.js';

/** How long a password reset link works (CU-04). */
export const RESET_LINK_MINUTES = 30;

const hashToken = (token: string) => createHash('sha256').update(token).digest('hex');

/** Fields that are safe to return to the client. */
const PUBLIC_USER = {
  id: true,
  name: true,
  email: true,
  phone: true,
  role: true,
  branchId: true,
  createdAt: true,
} as const;

/** Compared against when the email is unknown, so timing doesn't reveal it. */
const DUMMY_HASH = bcrypt.hashSync('not-a-real-password', 12);

@Injectable()
export class AuthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly jwtService: JwtService,
    private readonly audit: AuditService,
    private readonly notifications: NotificationsService,
  ) {}

  async signup(data: SignupDto) {
    const existingUser = await this.prisma.user.findUnique({
      where: { email: data.email },
    });

    if (existingUser) {
      throw new ConflictException('Email is already registered');
    }

    const hashedPassword = await bcrypt.hash(data.password, 12);

    try {
      const user = await this.prisma.user.create({
        data: {
          name: data.name,
          email: data.email,
          password: hashedPassword,
          phone: data.phone,
        },
        select: PUBLIC_USER,
      });

      return { message: 'Account created successfully', user };
    } catch (error) {
      // Two sign-ups with the same email at the same moment
      if (isUniqueViolation(error)) {
        throw new ConflictException('Email is already registered');
      }
      throw error;
    }
  }

  async login(data: LoginDto, ip?: string) {
    const user = await this.prisma.user.findUnique({
      where: { email: data.email },
    });

    const isPasswordValid = await bcrypt.compare(
      data.password,
      user?.password ?? DUMMY_HASH,
    );

    if (!user || !isPasswordValid || !user.isActive) {
      await this.audit.log({
        actor: user ? { sub: user.id, role: user.role } : null,
        action: 'LOGIN_FAILED',
        entity: 'User',
        entityId: user?.id,
        after: {
          email: data.email,
          reason: !user || !isPasswordValid ? 'bad_credentials' : 'inactive',
        },
        ip,
      });

      if (user && isPasswordValid && !user.isActive) {
        throw new UnauthorizedException('This account has been deactivated');
      }
      throw new UnauthorizedException('Invalid email or password');
    }

    const accessToken = await this.jwtService.signAsync({
      sub: user.id,
      email: user.email,
      role: user.role,
      branchId: user.branchId,
    });

    await this.audit.log({
      actor: { sub: user.id, role: user.role },
      action: 'LOGIN',
      entity: 'User',
      entityId: user.id,
      ip,
    });

    return {
      message: 'Login successful',
      accessToken,
      user: {
        id: user.id,
        name: user.name,
        email: user.email,
        phone: user.phone,
        role: user.role,
        branchId: user.branchId,
      },
    };
  }

  async getProfile(userId: number) {
    return this.prisma.user.findUniqueOrThrow({
      where: { id: userId },
      select: { ...PUBLIC_USER, branch: { select: { id: true, name: true } } },
    });
  }

  async updateProfile(userId: number, data: UpdateProfileDto) {
    return this.prisma.user.update({
      where: { id: userId },
      data,
      select: PUBLIC_USER,
    });
  }

  /**
   * Creates a single-use link to set a password and queues the email in the
   * same transaction. Older unused links stop working. Used for "forgot
   * password", staff invitations and admin-triggered resets (AD-03).
   */
  async issuePasswordLink(
    tx: Prisma.TransactionClient,
    user: { id: number; email: string },
    minutes: number,
    email: (link: string) => Omit<OutgoingEmail, 'to'>,
  ) {
    const token = randomBytes(32).toString('base64url');
    await tx.passwordResetToken.updateMany({
      where: { userId: user.id, usedAt: null },
      data: { usedAt: new Date() },
    });
    await tx.passwordResetToken.create({
      data: {
        userId: user.id,
        tokenHash: hashToken(token),
        expiresAt: new Date(Date.now() + minutes * 60_000),
      },
    });
    const link = `${env().PUBLIC_WEB_URL}/reset-password?token=${token}`;
    await this.notifications.enqueue(tx, { ...email(link), to: user.email });
  }

  /**
   * CU-04: emails a single-use reset link. Always succeeds with the same
   * message, so the page can't be used to find out who has an account.
   */
  async forgotPassword(email: string, ip?: string) {
    const user = await this.prisma.user.findUnique({ where: { email } });

    if (user?.isActive) {
      await this.prisma.$transaction(async (tx) => {
        await this.issuePasswordLink(tx, user, RESET_LINK_MINUTES, (link) =>
          passwordResetEmail(user.name, link, RESET_LINK_MINUTES),
        );
        await this.audit.log(
          { actor: { sub: user.id, role: user.role }, action: 'PASSWORD_RESET_REQUESTED', entity: 'User', entityId: user.id, ip },
          tx,
        );
      });
    }

    return {
      message: 'If an account exists for that email, we have sent a link to reset the password.',
    };
  }

  /** CU-04: sets a new password from a valid link and ends all other sessions. */
  async resetPassword(token: string, password: string, ip?: string) {
    const record = await this.prisma.passwordResetToken.findUnique({
      where: { tokenHash: hashToken(token) },
      include: { user: true },
    });

    if (!record || record.usedAt || record.expiresAt < new Date() || !record.user.isActive) {
      throw new BadRequestException('This reset link has expired or was already used. Please ask for a new one.');
    }

    const hashed = await bcrypt.hash(password, 12);
    await this.prisma.$transaction(async (tx) => {
      // Conditional, so the same link can't be used twice at the same moment
      const claimed = await tx.passwordResetToken.updateMany({
        where: { id: record.id, usedAt: null },
        data: { usedAt: new Date() },
      });
      if (claimed.count === 0) {
        throw new BadRequestException('This reset link has expired or was already used. Please ask for a new one.');
      }
      await tx.user.update({
        where: { id: record.userId },
        // Sessions issued before now stop working (see JwtAuthGuard)
        data: { password: hashed, passwordChangedAt: new Date() },
      });
      await this.audit.log(
        { actor: { sub: record.user.id, role: record.user.role }, action: 'PASSWORD_RESET', entity: 'User', entityId: record.userId, ip },
        tx,
      );
    });

    return { message: 'Your password has been changed. Please log in with your new password.' };
  }
}
