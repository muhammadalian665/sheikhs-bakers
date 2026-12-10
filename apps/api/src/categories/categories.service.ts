import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { CreateCategoryDto } from './dto/create-category.dto.js';
import { UpdateCategoryDto } from './dto/update-category.dto.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { AuditService } from '../audit/audit.service.js';
import type { AuthUser } from '../common/auth-user.js';
import { slugify } from '../common/slug.js';
import { isUniqueViolation } from '../common/prisma-errors.js';

@Injectable()
export class CategoriesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  /** Case-insensitive, so "Cakes" and "cakes" can't both exist. */
  private async assertNameFree(name: string, exceptId?: number) {
    const existing = await this.prisma.category.findFirst({
      where: {
        name: { equals: name, mode: 'insensitive' },
        id: exceptId ? { not: exceptId } : undefined,
      },
    });
    if (existing) throw new ConflictException('Category already exists');
  }

  private async uniqueSlug(name: string, exceptId?: number) {
    const base = slugify(name) || 'category';
    let slug = base;
    for (let n = 2; ; n++) {
      const taken = await this.prisma.category.findFirst({
        where: { slug, id: exceptId ? { not: exceptId } : undefined },
      });
      if (!taken) return slug;
      slug = `${base}-${n}`;
    }
  }

  async create(data: CreateCategoryDto, actor: AuthUser) {
    await this.assertNameFree(data.name);
    const slug = await this.uniqueSlug(data.name);

    try {
      return await this.prisma.$transaction(async (tx) => {
        const category = await tx.category.create({ data: Object.assign({}, data, { slug }) });
        await this.audit.log(
          { actor, action: 'CREATE', entity: 'Category', entityId: category.id, after: category },
          tx,
        );
        return category;
      });
    } catch (error) {
      if (isUniqueViolation(error)) throw new ConflictException('Category already exists');
      throw error;
    }
  }

  /** Public menu categories, in menu order (CU-01). */
  findActive() {
    return this.prisma.category.findMany({
      where: { isActive: true },
      orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }],
    });
  }

  /** Admin list including deactivated categories. */
  findAll() {
    return this.prisma.category.findMany({
      orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }],
      include: { _count: { select: { products: true } } },
    });
  }

  async findOne(id: number) {
    const category = await this.prisma.category.findFirst({
      where: { id, isActive: true },
    });
    if (!category) throw new NotFoundException('Category not found');
    return category;
  }

  async update(id: number, data: UpdateCategoryDto, actor: AuthUser) {
    const before = await this.prisma.category.findUnique({ where: { id } });
    if (!before) throw new NotFoundException('Category not found');

    let slug: string | undefined;
    if (data.name && data.name !== before.name) {
      await this.assertNameFree(data.name, id);
      slug = await this.uniqueSlug(data.name, id);
    }

    try {
      return await this.prisma.$transaction(async (tx) => {
        const after = await tx.category.update({
          where: { id },
          data: Object.assign({}, data, { slug }),
        });
        await this.audit.log(
          { actor, action: 'UPDATE', entity: 'Category', entityId: id, before, after },
          tx,
        );
        return after;
      });
    } catch (error) {
      if (isUniqueViolation(error)) throw new ConflictException('Category already exists');
      throw error;
    }
  }

  /**
   * BR-06: categories are deactivated, never hard-deleted, so existing
   * products and past orders keep their references.
   */
  async remove(id: number, actor: AuthUser) {
    const before = await this.prisma.category.findUnique({ where: { id } });
    if (!before) throw new NotFoundException('Category not found');

    return this.prisma.$transaction(async (tx) => {
      const after = await tx.category.update({
        where: { id },
        data: { isActive: false },
      });
      await this.audit.log(
        { actor, action: 'DEACTIVATE', entity: 'Category', entityId: id, before, after },
        tx,
      );
      return { message: 'Category deactivated', category: after };
    });
  }
}
