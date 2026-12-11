import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { randomBytes } from 'node:crypto';
import * as bcrypt from 'bcryptjs';
import { PrismaService } from '../prisma/prisma.service.js';
import { AuditService } from '../audit/audit.service.js';
import { AuthService, RESET_LINK_MINUTES } from '../auth/auth.service.js';
import { passwordResetEmail, staffInviteEmail } from '../notifications/notifications.service.js';
import type { AuthUser } from '../common/auth-user.js';
import { isUniqueViolation } from '../common/prisma-errors.js';
import { UserRole } from '../generated/prisma/enums.js';
import { CreateStaffDto, StaffQueryDto, UpdateStaffDto, type AssignableRole } from './dto/staff.dto.js';

/** New staff get a day to set their password from the invite. */
export const INVITE_LINK_HOURS = 24;

const STAFF_SELECT = {
  id: true,
  name: true,
  email: true,
  phone: true,
  role: true,
  isActive: true,
  createdAt: true,
  branch: { select: { id: true, name: true } },
} as const;

const ROLE_LABEL: Record<AssignableRole, string> = {
  BRANCH_STAFF: 'branch staff',
  BRANCH_MANAGER: 'branch manager',
  ADMIN: 'an admin',
};

/** AD-03: staff accounts, managed by the owner (admin). */
@Injectable()
export class StaffService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly auth: AuthService,
  ) {}

  list(query: StaffQueryDto) {
    return this.prisma.user.findMany({
      where: { role: { not: UserRole.CUSTOMER }, branchId: query.branchId },
      orderBy: [{ isActive: 'desc' }, { role: 'asc' }, { name: 'asc' }],
      select: STAFF_SELECT,
    });
  }

  private async branchFor(role: AssignableRole, branchId?: number) {
    if (role === 'ADMIN') return null;
    if (!branchId) throw new BadRequestException('Choose the branch this person works at.');
    const branch = await this.prisma.branch.findFirst({ where: { id: branchId, isActive: true } });
    if (!branch) throw new NotFoundException('Branch not found');
    return branch;
  }

  /**
   * Creates the account with an unusable random password and emails an
   * invitation link to choose one. The owner never sees a password.
   */
  async create(data: CreateStaffDto, actor: AuthUser, ip?: string) {
    const branch = await this.branchFor(data.role, data.branchId);
    const unusable = await bcrypt.hash(randomBytes(32).toString('hex'), 12);

    try {
      return await this.prisma.$transaction(async (tx) => {
        const user = await tx.user.create({
          data: {
            name: data.name,
            email: data.email,
            phone: data.phone,
            role: data.role,
            branchId: branch?.id ?? null,
            password: unusable,
          },
          select: STAFF_SELECT,
        });
        await this.auth.issuePasswordLink(tx, user, INVITE_LINK_HOURS * 60, (link) =>
          staffInviteEmail(user.name, ROLE_LABEL[data.role], branch?.name ?? null, link, INVITE_LINK_HOURS),
        );
        await this.audit.log({ actor, action: 'CREATE', entity: 'User', entityId: user.id, after: user, ip }, tx);
        return user;
      });
    } catch (error) {
      if (isUniqueViolation(error)) throw new ConflictException('An account with this email already exists');
      throw error;
    }
  }

  private async findStaff(id: number) {
    const user = await this.prisma.user.findUnique({ where: { id }, select: { ...STAFF_SELECT, branchId: true } });
    if (!user || user.role === UserRole.CUSTOMER) throw new NotFoundException('Staff member not found');
    if (user.role === UserRole.SUPER_DEV) {
      throw new ForbiddenException('The developer account can only be changed by the developer.');
    }
    return user;
  }

  async update(id: number, data: UpdateStaffDto, actor: AuthUser, ip?: string) {
    const before = await this.findStaff(id);

    if (id === actor.sub && (data.isActive === false || (data.role && data.role !== before.role))) {
      throw new BadRequestException("You can't deactivate your own account or change your own role.");
    }

    const role = (data.role ?? before.role) as AssignableRole;
    const branchId = role === 'ADMIN' ? null : (data.branchId ?? before.branchId ?? undefined);
    const branch = await this.branchFor(role, branchId ?? undefined);

    return this.prisma.$transaction(async (tx) => {
      const after = await tx.user.update({
        where: { id },
        data: {
          name: data.name,
          role,
          branchId: branch?.id ?? null,
          isActive: data.isActive,
        },
        select: STAFF_SELECT,
      });
      await this.audit.log(
        {
          actor,
          action: data.isActive === false ? 'DEACTIVATE' : data.isActive === true && !before.isActive ? 'REACTIVATE' : 'UPDATE',
          entity: 'User',
          entityId: id,
          before,
          after,
          ip,
        },
        tx,
      );
      return after;
    });
  }

  /** Emails the staff member a link to set a new password. */
  async sendPasswordReset(id: number, actor: AuthUser, ip?: string) {
    const user = await this.findStaff(id);
    if (!user.isActive) throw new BadRequestException('Reactivate this account first.');

    await this.prisma.$transaction(async (tx) => {
      await this.auth.issuePasswordLink(tx, user, RESET_LINK_MINUTES, (link) =>
        passwordResetEmail(user.name, link, RESET_LINK_MINUTES),
      );
      await this.audit.log({ actor, action: 'PASSWORD_RESET_SENT', entity: 'User', entityId: id, ip }, tx);
    });
    return { message: `A password reset link has been emailed to ${user.email}.` };
  }
}
