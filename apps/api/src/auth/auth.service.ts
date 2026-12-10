import {
  ConflictException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import * as bcrypt from 'bcryptjs';
import { PrismaService } from '../prisma/prisma.service.js';
import { AuditService } from '../audit/audit.service.js';
import { isUniqueViolation } from '../common/prisma-errors.js';
import { SignupDto } from './dto/signup.dto.js';
import { LoginDto } from './dto/login.dto.js';
import { UpdateProfileDto } from './dto/update-profile.dto.js';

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
}
