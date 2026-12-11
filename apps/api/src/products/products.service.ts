import {
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { CreateProductDto, VariantDto } from './dto/create-product.dto.js';
import { UpdateProductDto, UpdateVariantDto } from './dto/update-product.dto.js';
import { ProductQueryDto, UpdateBranchProductDto } from './dto/product-query.dto.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { AuditService } from '../audit/audit.service.js';
import { InventoryService } from '../inventory/inventory.service.js';
import { LowStockService } from '../inventory/low-stock.service.js';
import { StockReason } from '../generated/prisma/enums.js';
import type { AuthUser } from '../common/auth-user.js';
import { isAdmin, scopeBranch } from '../common/branch-scope.js';
import { slugify } from '../common/slug.js';
import { Prisma } from '../generated/prisma/client.js';

/** Words this similar to the product name count as a match (CU-02). */
const SEARCH_SIMILARITY = 0.4;

type BranchRow = {
  branchId: number;
  isAvailable: boolean;
  stockQty: number;
  priceOverridePaisa: number | null;
};

/** Ready items need stock; made-to-order items only need to be switched on. */
function isSellable(row: BranchRow | undefined, isMadeToOrder: boolean) {
  return !!row && row.isAvailable && (isMadeToOrder || row.stockQty > 0);
}

@Injectable()
export class ProductsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly inventory: InventoryService,
    private readonly lowStock: LowStockService,
  ) {}

  // ───────────── Public catalogue ─────────────

  private publicInclude(branchId?: number) {
    return {
      category: { select: { id: true, name: true, slug: true } },
      variants: {
        where: { isActive: true },
        orderBy: [{ sortOrder: 'asc' }, { pricePaisa: 'asc' }],
        include: {
          branchProducts: {
            where: { branch: { isActive: true }, branchId },
            select: {
              branchId: true,
              isAvailable: true,
              stockQty: true,
              priceOverridePaisa: true,
            },
          },
        },
      },
    } satisfies Prisma.ProductInclude;
  }

  /**
   * Shapes a product for customers. With a branch, prices and availability
   * are for that branch; without one, a size is "available" if any active
   * branch can sell it. Stock counts are never exposed.
   */
  private toPublic(
    product: Prisma.ProductGetPayload<{
      include: ReturnType<ProductsService['publicInclude']>;
    }>,
    branchId?: number,
  ) {
    const variants = product.variants.map((variant) => {
      const rows = variant.branchProducts;
      const row = branchId ? rows.find((r) => r.branchId === branchId) : undefined;
      return {
        id: variant.id,
        label: variant.label,
        pricePaisa: row?.priceOverridePaisa ?? variant.pricePaisa,
        available: branchId
          ? isSellable(row, product.isMadeToOrder)
          : rows.some((r) => isSellable(r, product.isMadeToOrder)),
      };
    });

    return {
      id: product.id,
      name: product.name,
      slug: product.slug,
      description: product.description,
      imageUrl: product.imageUrl,
      isMadeToOrder: product.isMadeToOrder,
      leadTimeMinutes: product.leadTimeMinutes,
      category: product.category,
      fromPricePaisa: Math.min(...variants.map((v) => v.pricePaisa)),
      available: variants.some((v) => v.available),
      variants,
    };
  }

  /** Product ids whose name or description matches, typos included. */
  private async searchIds(q: string): Promise<number[]> {
    const like = `%${q.replace(/[\\%_]/g, (c) => `\\${c}`)}%`;
    const rows = await this.prisma.$queryRaw<{ id: number }[]>`
      SELECT p."id"
      FROM "Product" p
      WHERE p."isActive"
        AND (
          p."name" ILIKE ${like}
          OR p."description" ILIKE ${like}
          OR word_similarity(lower(${q}), lower(p."name")) >= ${SEARCH_SIMILARITY}
        )
      ORDER BY word_similarity(lower(${q}), lower(p."name")) DESC
      LIMIT 100`;
    return rows.map((r) => r.id);
  }

  async findPublic(query: ProductQueryDto) {
    const ids = query.q ? await this.searchIds(query.q) : undefined;
    if (ids && ids.length === 0) return [];

    const products = await this.prisma.product.findMany({
      where: {
        isActive: true,
        id: ids ? { in: ids } : undefined,
        category: { isActive: true, slug: query.category },
        variants: { some: { isActive: true } },
      },
      include: this.publicInclude(query.branchId),
      orderBy: [{ category: { sortOrder: 'asc' } }, { name: 'asc' }],
    });

    const shaped = products.map((p) => this.toPublic(p, query.branchId));

    // Keep best search matches first
    if (ids) {
      const rank = new Map(ids.map((id, i) => [id, i]));
      shaped.sort((a, b) => rank.get(a.id)! - rank.get(b.id)!);
    }
    return shaped;
  }

  /** Product page by numeric id or slug (SRS §13.2 uses the slug). */
  async findPublicOne(idOrSlug: string, branchId?: number) {
    const id = /^\d+$/.test(idOrSlug) ? Number(idOrSlug) : undefined;
    const product = await this.prisma.product.findFirst({
      where: {
        ...(id ? { id } : { slug: idOrSlug }),
        isActive: true,
        category: { isActive: true },
      },
      include: this.publicInclude(branchId),
    });

    if (!product || product.variants.length === 0) {
      throw new NotFoundException('Product not found');
    }
    return this.toPublic(product, branchId);
  }

  // ───────────── Admin menu management (AD-01) ─────────────

  private async assertCategory(categoryId: number) {
    const category = await this.prisma.category.findUnique({
      where: { id: categoryId },
    });
    if (!category) throw new NotFoundException('Category not found');
  }

  private async uniqueSlug(name: string, exceptId?: number) {
    const base = slugify(name) || 'product';
    let slug = base;
    for (let n = 2; ; n++) {
      const taken = await this.prisma.product.findFirst({
        where: { slug, id: exceptId ? { not: exceptId } : undefined },
      });
      if (!taken) return slug;
      slug = `${base}-${n}`;
    }
  }

  findAllAdmin() {
    return this.prisma.product.findMany({
      orderBy: [{ category: { sortOrder: 'asc' } }, { name: 'asc' }],
      include: {
        category: { select: { id: true, name: true, isActive: true } },
        variants: { orderBy: [{ sortOrder: 'asc' }, { pricePaisa: 'asc' }] },
      },
    });
  }

  async findOneAdmin(id: number) {
    const product = await this.prisma.product.findUnique({
      where: { id },
      include: {
        category: true,
        variants: { orderBy: [{ sortOrder: 'asc' }, { pricePaisa: 'asc' }] },
      },
    });
    if (!product) throw new NotFoundException('Product not found');
    return product;
  }

  /** AD-01 edit screen: the product with each size's price and availability per branch. */
  async findOneAdminDetail(id: number) {
    const product = await this.prisma.product.findUnique({
      where: { id },
      include: {
        category: { select: { id: true, name: true, isActive: true } },
        variants: {
          orderBy: [{ sortOrder: 'asc' }, { pricePaisa: 'asc' }],
          include: {
            branchProducts: {
              select: { branchId: true, priceOverridePaisa: true, isAvailable: true, stockQty: true },
              orderBy: { branchId: 'asc' },
            },
          },
        },
      },
    });
    if (!product) throw new NotFoundException('Product not found');
    return product;
  }

  /** Lists every new size at every branch, switched on with zero stock. */
  private async listAtAllBranches(tx: Prisma.TransactionClient, variantIds: number[]) {
    const branches = await tx.branch.findMany({ select: { id: true } });
    await tx.branchProduct.createMany({
      data: branches.flatMap((b) =>
        variantIds.map((variantId) => ({ branchId: b.id, variantId })),
      ),
      skipDuplicates: true,
    });
  }

  async create(data: CreateProductDto, actor: AuthUser) {
    await this.assertCategory(data.categoryId);
    const slug = await this.uniqueSlug(data.name);
    const { variants, ...fields } = data;

    return this.prisma.$transaction(async (tx) => {
      const product = await tx.product.create({
        data: {
          ...fields,
          slug,
          variants: {
            create: variants.map((v, i) => Object.assign({}, v, { sortOrder: v.sortOrder ?? i })),
          },
        },
        include: { variants: true },
      });

      await this.listAtAllBranches(tx, product.variants.map((v) => v.id));
      await this.audit.log(
        { actor, action: 'CREATE', entity: 'Product', entityId: product.id, after: product },
        tx,
      );
      return product;
    });
  }

  async update(id: number, data: UpdateProductDto, actor: AuthUser) {
    const before = await this.findOneAdmin(id);
    if (data.categoryId !== undefined) await this.assertCategory(data.categoryId);

    const slug =
      data.name && data.name !== before.name
        ? await this.uniqueSlug(data.name, id)
        : undefined;

    return this.prisma.$transaction(async (tx) => {
      const after = await tx.product.update({
        where: { id },
        data: Object.assign({}, data, { slug }),
        include: { variants: true },
      });
      await this.audit.log(
        { actor, action: 'UPDATE', entity: 'Product', entityId: id, before, after },
        tx,
      );
      return after;
    });
  }

  /**
   * BR-06: deactivate instead of deleting, so carts, past orders and
   * reports keep working. (Previously a hard delete, which failed with a
   * 500 whenever the product was in someone's cart.)
   */
  async remove(id: number, actor: AuthUser) {
    const before = await this.findOneAdmin(id);

    return this.prisma.$transaction(async (tx) => {
      const after = await tx.product.update({
        where: { id },
        data: { isActive: false },
      });
      await this.audit.log(
        { actor, action: 'DEACTIVATE', entity: 'Product', entityId: id, before, after },
        tx,
      );
      return { message: 'Product deactivated', product: after };
    });
  }

  async addVariant(productId: number, data: VariantDto, actor: AuthUser) {
    await this.findOneAdmin(productId);

    return this.prisma.$transaction(async (tx) => {
      const variant = await tx.productVariant.create({
        data: Object.assign({}, data, { productId }),
      });
      await this.listAtAllBranches(tx, [variant.id]);
      await this.audit.log(
        { actor, action: 'CREATE', entity: 'ProductVariant', entityId: variant.id, after: variant },
        tx,
      );
      return variant;
    });
  }

  async updateVariant(
    productId: number,
    variantId: number,
    data: UpdateVariantDto,
    actor: AuthUser,
  ) {
    const before = await this.prisma.productVariant.findFirst({
      where: { id: variantId, productId },
    });
    if (!before) throw new NotFoundException('Size not found');

    return this.prisma.$transaction(async (tx) => {
      const after = await tx.productVariant.update({
        where: { id: variantId },
        data,
      });
      await this.audit.log(
        { actor, action: 'UPDATE', entity: 'ProductVariant', entityId: variantId, before, after },
        tx,
      );
      return after;
    });
  }

  // ───────────── Branch availability and stock (ST-03, BR-12) ─────────────

  async findBranchStock(user: AuthUser, requestedBranchId?: number) {
    const branchId = scopeBranch(user, requestedBranchId);
    if (!branchId) {
      throw new NotFoundException('Choose a branch to view its stock');
    }

    const rows = await this.prisma.branchProduct.findMany({
      where: {
        branchId,
        variant: { isActive: true, product: { isActive: true } },
      },
      include: {
        variant: {
          select: {
            id: true,
            label: true,
            pricePaisa: true,
            product: {
              select: {
                id: true,
                name: true,
                isMadeToOrder: true,
                category: { select: { name: true, sortOrder: true } },
              },
            },
          },
        },
      },
    });

    return rows
      .map((row) => ({
        branchId: row.branchId,
        variantId: row.variantId,
        productId: row.variant.product.id,
        productName: row.variant.product.name,
        categoryName: row.variant.product.category.name,
        categorySort: row.variant.product.category.sortOrder,
        label: row.variant.label,
        isMadeToOrder: row.variant.product.isMadeToOrder,
        basePricePaisa: row.variant.pricePaisa,
        priceOverridePaisa: row.priceOverridePaisa,
        stockQty: row.stockQty,
        lowThreshold: row.lowThreshold,
        isAvailable: row.isAvailable,
      }))
      .sort(
        (a, b) =>
          a.categorySort - b.categorySort ||
          a.productName.localeCompare(b.productName) ||
          a.label.localeCompare(b.label),
      );
  }

  async updateBranchProduct(
    user: AuthUser,
    variantId: number,
    data: UpdateBranchProductDto,
    requestedBranchId?: number,
  ) {
    if (data.priceOverridePaisa !== undefined && !isAdmin(user)) {
      // BR-07: staff cannot change prices
      throw new ForbiddenException('Only an admin can change prices');
    }
    if (data.lowThreshold !== undefined && !isAdmin(user)) {
      throw new ForbiddenException('Only an admin can change low-stock levels');
    }

    const branchId = scopeBranch(user, requestedBranchId);
    if (!branchId) throw new NotFoundException('Choose a branch');

    const key = { branchId_variantId: { branchId, variantId } };
    const before = await this.prisma.branchProduct.findUnique({ where: key });
    if (!before) throw new NotFoundException('This item is not listed at your branch');

    return this.prisma.$transaction(async (tx) => {
      const after = await tx.branchProduct.update({ where: key, data });
      // Stock history (SRS §11): a staff count is an adjustment
      if (data.stockQty !== undefined && data.stockQty !== before.stockQty) {
        await this.inventory.recordProduct(tx, {
          branchId,
          variantId,
          delta: data.stockQty - before.stockQty,
          reason: StockReason.ADJUST,
          byUserId: user.sub,
          note: 'Stock count',
        });
      }
      await this.audit.log(
        {
          actor: user,
          action: 'UPDATE',
          entity: 'BranchProduct',
          entityId: `${branchId}:${variantId}`,
          before,
          after,
        },
        tx,
      );
      return after;
    }).then((after) => {
      this.lowStock.checkSoon();
      return after;
    });
  }
}
