import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';
import { AuditService } from '../audit/audit.service.js';
import type { AuthUser } from '../common/auth-user.js';
import { isUniqueViolation } from '../common/prisma-errors.js';
import {
  CreateBranchDto,
  CreateZoneDto,
  UpdateBranchDto,
  UpdateZoneDto,
} from './dto/branch.dto.js';

const PUBLIC_BRANCH = {
  id: true,
  name: true,
  address: true,
  phone: true,
  opensAt: true,
  closesAt: true,
  deliveryZones: {
    where: { isActive: true },
    orderBy: { name: 'asc' },
    select: {
      id: true,
      name: true,
      feePaisa: true,
      minOrderPaisa: true,
      estMinutes: true,
    },
  },
} as const;

@Injectable()
export class BranchesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  /** Public list: active branches and their active delivery zones. */
  findActive() {
    return this.prisma.branch.findMany({
      where: { isActive: true },
      orderBy: { id: 'asc' },
      select: PUBLIC_BRANCH,
    });
  }

  async findActiveOne(id: number) {
    const branch = await this.prisma.branch.findFirst({
      where: { id, isActive: true },
      select: PUBLIC_BRANCH,
    });
    if (!branch) throw new NotFoundException('Branch not found');
    return branch;
  }

  /** Admin list, including inactive branches and zones. */
  findAll() {
    return this.prisma.branch.findMany({
      orderBy: { id: 'asc' },
      include: { deliveryZones: { orderBy: { name: 'asc' } } },
    });
  }

  findMyBranch(branchId: number) {
    return this.prisma.branch.findUnique({
      where: { id: branchId },
      select: PUBLIC_BRANCH,
    });
  }

  async create(data: CreateBranchDto, actor: AuthUser) {
    return this.prisma.$transaction(async (tx) => {
      const branch = await tx.branch.create({ data });

      // Every existing size is listed at the new branch, with zero stock.
      const variants = await tx.productVariant.findMany({ select: { id: true } });
      if (variants.length > 0) {
        await tx.branchProduct.createMany({
          data: variants.map((v) => ({ branchId: branch.id, variantId: v.id })),
        });
      }

      await this.audit.log(
        { actor, action: 'CREATE', entity: 'Branch', entityId: branch.id, after: branch },
        tx,
      );
      return branch;
    });
  }

  async update(id: number, data: UpdateBranchDto, actor: AuthUser) {
    const before = await this.prisma.branch.findUnique({ where: { id } });
    if (!before) throw new NotFoundException('Branch not found');

    return this.prisma.$transaction(async (tx) => {
      const after = await tx.branch.update({ where: { id }, data });
      await this.audit.log(
        {
          actor,
          action: data.isActive === false ? 'DEACTIVATE' : 'UPDATE',
          entity: 'Branch',
          entityId: id,
          before,
          after,
        },
        tx,
      );
      return after;
    });
  }

  async createZone(branchId: number, data: CreateZoneDto, actor: AuthUser) {
    const branch = await this.prisma.branch.findUnique({ where: { id: branchId } });
    if (!branch) throw new NotFoundException('Branch not found');

    try {
      return await this.prisma.$transaction(async (tx) => {
        const zone = await tx.deliveryZone.create({ data: Object.assign({}, data, { branchId }) });
        await this.audit.log(
          { actor, action: 'CREATE', entity: 'DeliveryZone', entityId: zone.id, after: zone },
          tx,
        );
        return zone;
      });
    } catch (error) {
      if (isUniqueViolation(error)) {
        throw new ConflictException('This branch already has a zone with that name');
      }
      throw error;
    }
  }

  async updateZone(
    branchId: number,
    zoneId: number,
    data: UpdateZoneDto,
    actor: AuthUser,
  ) {
    const before = await this.prisma.deliveryZone.findFirst({
      where: { id: zoneId, branchId },
    });
    if (!before) throw new NotFoundException('Delivery zone not found');

    try {
      return await this.prisma.$transaction(async (tx) => {
        const after = await tx.deliveryZone.update({ where: { id: zoneId }, data });
        await this.audit.log(
          { actor, action: 'UPDATE', entity: 'DeliveryZone', entityId: zoneId, before, after },
          tx,
        );
        return after;
      });
    } catch (error) {
      if (isUniqueViolation(error)) {
        throw new ConflictException('This branch already has a zone with that name');
      }
      throw error;
    }
  }
}
