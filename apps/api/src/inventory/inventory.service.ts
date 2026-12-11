import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';
import { AuditService } from '../audit/audit.service.js';
import type { Prisma } from '../generated/prisma/client.js';
import { StockItemType, StockReason } from '../generated/prisma/enums.js';
import type { AuthUser } from '../common/auth-user.js';
import { scopeBranch } from '../common/branch-scope.js';
import { isUniqueViolation } from '../common/prisma-errors.js';
import { LowStockService } from './low-stock.service.js';
import type {
  CreateIngredientDto,
  RecipeDto,
  RecordMovementDto,
  UpdateIngredientDto,
} from './dto/inventory.dto.js';

type Tx = Prisma.TransactionClient;

export interface Shortage {
  ingredient: string;
  unit: string;
  needed: number;
  short: number;
}

/** AD-05 / ST-06: ingredients, recipes and the stock history. */
@Injectable()
export class InventoryService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly lowStock: LowStockService,
  ) {}

  /** Call after a committed stock change: schedules a low-stock check (SY-02). */
  stockChanged() {
    this.lowStock.checkSoon();
  }

  // ───────────── History (SRS §11 stock_movements) ─────────────

  /** Records a product stock change after it has been applied. */
  async recordProduct(
    tx: Tx,
    data: { branchId: number; variantId: number; delta: number; reason: StockReason; refOrderId?: number; byUserId?: number; note?: string },
  ) {
    if (data.delta === 0) return;
    const row = await tx.branchProduct.findUnique({
      where: { branchId_variantId: { branchId: data.branchId, variantId: data.variantId } },
      select: { stockQty: true },
    });
    await tx.stockMovement.create({
      data: { ...data, itemType: StockItemType.PRODUCT, balanceAfter: row?.stockQty ?? 0 },
    });
  }

  // ───────────── Admin: ingredients, thresholds, recipes ─────────────

  listIngredients() {
    return this.prisma.ingredient.findMany({
      orderBy: [{ isActive: 'desc' }, { name: 'asc' }],
      include: { stock: { select: { branchId: true, qty: true, lowThreshold: true } } },
    });
  }

  async createIngredient(data: CreateIngredientDto, actor: AuthUser) {
    try {
      return await this.prisma.$transaction(async (tx) => {
        const ingredient = await tx.ingredient.create({ data });
        const branches = await tx.branch.findMany({ select: { id: true } });
        await tx.branchIngredientStock.createMany({
          data: branches.map((b) => ({ branchId: b.id, ingredientId: ingredient.id })),
        });
        await this.audit.log({ actor, action: 'CREATE', entity: 'Ingredient', entityId: ingredient.id, after: ingredient }, tx);
        return ingredient;
      });
    } catch (error) {
      if (isUniqueViolation(error)) throw new ConflictException('An ingredient with this name already exists');
      throw error;
    }
  }

  async updateIngredient(id: number, data: UpdateIngredientDto, actor: AuthUser) {
    const before = await this.prisma.ingredient.findUnique({ where: { id } });
    if (!before) throw new NotFoundException('Ingredient not found');
    try {
      return await this.prisma.$transaction(async (tx) => {
        const after = await tx.ingredient.update({ where: { id }, data });
        await this.audit.log(
          { actor, action: data.isActive === false ? 'DEACTIVATE' : 'UPDATE', entity: 'Ingredient', entityId: id, before, after },
          tx,
        );
        return after;
      });
    } catch (error) {
      if (isUniqueViolation(error)) throw new ConflictException('An ingredient with this name already exists');
      throw error;
    }
  }

  async setThreshold(branchId: number, ingredientId: number, lowThreshold: number, actor: AuthUser) {
    await this.assertBranchAndIngredient(branchId, ingredientId);
    return this.prisma.$transaction(async (tx) => {
      const row = await tx.branchIngredientStock.upsert({
        where: { branchId_ingredientId: { branchId, ingredientId } },
        update: { lowThreshold },
        create: { branchId, ingredientId, lowThreshold },
      });
      await this.audit.log(
        { actor, action: 'UPDATE', entity: 'BranchIngredientStock', entityId: `${branchId}:${ingredientId}`, after: { lowThreshold } },
        tx,
      );
      return row;
    });
  }

  async getRecipe(variantId: number) {
    const variant = await this.prisma.productVariant.findUnique({
      where: { id: variantId },
      select: {
        id: true,
        label: true,
        product: { select: { name: true } },
        recipe: { include: { ingredient: { select: { id: true, name: true, unit: true } } }, orderBy: { id: 'asc' } },
      },
    });
    if (!variant) throw new NotFoundException('Size not found');
    return variant;
  }

  /** Replaces a size's recipe (what one unit uses). */
  async setRecipe(variantId: number, data: RecipeDto, actor: AuthUser) {
    const before = await this.getRecipe(variantId);
    const ids = data.items.map((i) => i.ingredientId);
    if (new Set(ids).size !== ids.length) throw new BadRequestException('Each ingredient can appear only once.');
    const found = await this.prisma.ingredient.count({ where: { id: { in: ids } } });
    if (found !== ids.length) throw new NotFoundException('Ingredient not found');

    return this.prisma.$transaction(async (tx) => {
      await tx.recipe.deleteMany({ where: { variantId } });
      if (data.items.length) {
        await tx.recipe.createMany({ data: data.items.map((i) => ({ ingredientId: i.ingredientId, qtyPerUnit: i.qtyPerUnit, variantId })) });
      }
      await this.audit.log(
        {
          actor,
          action: 'UPDATE',
          entity: 'Recipe',
          entityId: variantId,
          before: before.recipe.map((r) => ({ ingredientId: r.ingredientId, qtyPerUnit: r.qtyPerUnit })),
          after: data.items,
        },
        tx,
      );
      return this.getRecipeTx(tx, variantId);
    });
  }

  private getRecipeTx(tx: Tx, variantId: number) {
    return tx.recipe.findMany({
      where: { variantId },
      include: { ingredient: { select: { id: true, name: true, unit: true } } },
      orderBy: { id: 'asc' },
    });
  }

  private async assertBranchAndIngredient(branchId: number, ingredientId: number) {
    const [branch, ingredient] = await Promise.all([
      this.prisma.branch.findUnique({ where: { id: branchId } }),
      this.prisma.ingredient.findUnique({ where: { id: ingredientId } }),
    ]);
    if (!branch) throw new NotFoundException('Branch not found');
    if (!ingredient) throw new NotFoundException('Ingredient not found');
    return ingredient;
  }

  // ───────────── Branch stock (ST-06) ─────────────

  async branchStock(user: AuthUser, requestedBranchId?: number) {
    const branchId = scopeBranch(user, requestedBranchId);
    if (!branchId) throw new BadRequestException('Choose a branch');

    const ingredients = await this.prisma.ingredient.findMany({
      where: { isActive: true },
      orderBy: { name: 'asc' },
      include: { stock: { where: { branchId } } },
    });
    return ingredients.map((i) => {
      const row = i.stock[0];
      const qty = row?.qty ?? 0;
      const lowThreshold = row?.lowThreshold ?? 0;
      return { ingredientId: i.id, name: i.name, unit: i.unit, qty, lowThreshold, low: lowThreshold > 0 && qty <= lowThreshold };
    });
  }

  /**
   * ST-06: received, used, wasted (reason required) or counted (sets the
   * real amount). Used/wasted can't take more than the branch has.
   */
  async recordMovement(user: AuthUser, data: RecordMovementDto, requestedBranchId?: number) {
    const branchId = scopeBranch(user, requestedBranchId);
    if (!branchId) throw new BadRequestException('Choose a branch');
    const ingredient = await this.assertBranchAndIngredient(branchId, data.ingredientId);
    if (!ingredient.isActive) throw new BadRequestException('This ingredient is no longer tracked.');
    if (data.kind === 'WASTED' && !data.note?.trim()) {
      throw new BadRequestException('Please say why it was wasted.');
    }

    const result = await this.prisma.$transaction(async (tx) => {
      await tx.branchIngredientStock.upsert({
        where: { branchId_ingredientId: { branchId, ingredientId: data.ingredientId } },
        update: {},
        create: { branchId, ingredientId: data.ingredientId },
      });

      let rows: { qty: number; before: number }[];
      if (data.kind === 'COUNTED') {
        // Lock the row, then set the counted amount
        const [{ qty: before }] = await tx.$queryRaw<{ qty: number }[]>`
          SELECT "qty" FROM "BranchIngredientStock"
          WHERE "branchId" = ${branchId} AND "ingredientId" = ${data.ingredientId}
          FOR UPDATE`;
        await tx.branchIngredientStock.update({
          where: { branchId_ingredientId: { branchId, ingredientId: data.ingredientId } },
          data: { qty: data.qty },
        });
        rows = [{ qty: data.qty, before }];
      } else {
        const delta = data.kind === 'RECEIVED' ? data.qty : -data.qty;
        // Conditional: never below zero (the CHECK constraint backs this up)
        rows = await tx.$queryRaw`
          UPDATE "BranchIngredientStock" SET "qty" = "qty" + ${delta}, "updatedAt" = NOW()
          WHERE "branchId" = ${branchId} AND "ingredientId" = ${data.ingredientId} AND "qty" + ${delta} >= 0
          RETURNING "qty", "qty" - ${delta} AS "before"`;
        if (rows.length === 0) {
          const current = await tx.branchIngredientStock.findUniqueOrThrow({
            where: { branchId_ingredientId: { branchId, ingredientId: data.ingredientId } },
          });
          throw new BadRequestException(
            `Only ${current.qty} ${ingredient.unit.toLowerCase()} of ${ingredient.name} is recorded. Record a count instead if the real amount is different.`,
          );
        }
      }

      const [{ qty, before }] = rows;
      const reason =
        data.kind === 'RECEIVED' ? StockReason.RESTOCK
        : data.kind === 'USED' ? StockReason.USAGE
        : data.kind === 'WASTED' ? StockReason.WASTE
        : StockReason.ADJUST;
      await tx.stockMovement.create({
        data: {
          branchId,
          itemType: StockItemType.INGREDIENT,
          ingredientId: data.ingredientId,
          delta: qty - before,
          balanceAfter: qty,
          reason,
          byUserId: user.sub,
          note: data.note?.trim() || null,
        },
      });
      await this.audit.log(
        {
          actor: user,
          action: `STOCK_${data.kind}`,
          entity: 'BranchIngredientStock',
          entityId: `${branchId}:${data.ingredientId}`,
          before: { qty: before },
          after: { qty, note: data.note },
        },
        tx,
      );
      return { ingredientId: data.ingredientId, name: ingredient.name, unit: ingredient.unit, qty };
    });

    this.lowStock.checkSoon();
    return result;
  }

  /** Stock history for one branch: products and ingredients, newest first. */
  async history(user: AuthUser, requestedBranchId?: number, limit = 50) {
    const branchId = scopeBranch(user, requestedBranchId);
    if (!branchId) throw new BadRequestException('Choose a branch');

    const moves = await this.prisma.stockMovement.findMany({
      where: { branchId },
      orderBy: { id: 'desc' },
      take: Math.min(Math.max(limit, 1), 200),
    });
    const [ingredients, variants, users] = await Promise.all([
      this.prisma.ingredient.findMany({
        where: { id: { in: moves.flatMap((m) => (m.ingredientId ? [m.ingredientId] : [])) } },
        select: { id: true, name: true, unit: true },
      }),
      this.prisma.productVariant.findMany({
        where: { id: { in: moves.flatMap((m) => (m.variantId ? [m.variantId] : [])) } },
        select: { id: true, label: true, product: { select: { name: true } } },
      }),
      this.prisma.user.findMany({
        where: { id: { in: moves.flatMap((m) => (m.byUserId ? [m.byUserId] : [])) } },
        select: { id: true, name: true },
      }),
    ]);

    return moves.map((m) => {
      const ingredient = ingredients.find((i) => i.id === m.ingredientId);
      const variant = variants.find((v) => v.id === m.variantId);
      return {
        id: m.id,
        at: m.at,
        itemType: m.itemType,
        item: ingredient ? ingredient.name : variant ? `${variant.product.name} (${variant.label})` : '—',
        unit: ingredient?.unit ?? 'PCS',
        delta: m.delta,
        balanceAfter: m.balanceAfter,
        reason: m.reason,
        refOrderId: m.refOrderId,
        by: users.find((u) => u.id === m.byUserId)?.name ?? null,
        note: m.note,
      };
    });
  }

  /**
   * For the order board: ingredients each order was short of when it
   * started preparing, e.g. "Eggs: short by 1 pcs".
   */
  async shortagesFor(branchId: number | undefined, orderIds: number[]): Promise<Map<number, string[]>> {
    const result = new Map<number, string[]>();
    if (orderIds.length === 0) return result;
    const moves = await this.prisma.stockMovement.findMany({
      where: { branchId, refOrderId: { in: orderIds }, reason: StockReason.USAGE, note: { startsWith: 'Short by' } },
      select: { refOrderId: true, ingredientId: true, note: true },
      orderBy: { id: 'asc' },
    });
    if (moves.length === 0) return result;
    const names = await this.prisma.ingredient.findMany({
      where: { id: { in: moves.flatMap((m) => (m.ingredientId ? [m.ingredientId] : [])) } },
      select: { id: true, name: true },
    });
    for (const m of moves) {
      const name = names.find((n) => n.id === m.ingredientId)?.name ?? 'An ingredient';
      const list = result.get(m.refOrderId!) ?? [];
      list.push(`${name}: ${m.note!.charAt(0).toLowerCase()}${m.note!.slice(1)}`);
      result.set(m.refOrderId!, list);
    }
    return result;
  }

  // ───────────── Automatic use when an order is prepared (SRS §12.2) ─────────────

  /**
   * Deducts the recipe ingredients of an order moving to PREPARING. Stock
   * stops at zero; anything missing is returned as a shortage for staff
   * and noted in the history. Rows are locked so parallel orders can't
   * miscount.
   */
  async deductForOrder(
    tx: Tx,
    order: { id: number; branchId: number; items: { variantId: number; qty: number }[] },
    byUserId: number,
  ): Promise<Shortage[]> {
    const recipes = await tx.recipe.findMany({
      where: { variantId: { in: order.items.map((i) => i.variantId) } },
      include: { ingredient: { select: { id: true, name: true, unit: true, isActive: true } } },
    });
    const needs = new Map<number, { name: string; unit: string; needed: number }>();
    for (const item of order.items) {
      for (const r of recipes.filter((x) => x.variantId === item.variantId && x.ingredient.isActive)) {
        const current = needs.get(r.ingredientId) ?? { name: r.ingredient.name, unit: r.ingredient.unit, needed: 0 };
        current.needed += r.qtyPerUnit * item.qty;
        needs.set(r.ingredientId, current);
      }
    }

    const shortages: Shortage[] = [];
    // Fixed order (by id) so parallel deductions can't deadlock
    for (const ingredientId of [...needs.keys()].sort((a, b) => a - b)) {
      const need = needs.get(ingredientId)!;
      await tx.branchIngredientStock.upsert({
        where: { branchId_ingredientId: { branchId: order.branchId, ingredientId } },
        update: {},
        create: { branchId: order.branchId, ingredientId },
      });
      const [{ qty }] = await tx.$queryRaw<{ qty: number }[]>`
        SELECT "qty" FROM "BranchIngredientStock"
        WHERE "branchId" = ${order.branchId} AND "ingredientId" = ${ingredientId}
        FOR UPDATE`;
      const after = Math.max(qty - need.needed, 0);
      const short = need.needed - (qty - after);
      await tx.branchIngredientStock.update({
        where: { branchId_ingredientId: { branchId: order.branchId, ingredientId } },
        data: { qty: after },
      });
      await tx.stockMovement.create({
        data: {
          branchId: order.branchId,
          itemType: StockItemType.INGREDIENT,
          ingredientId,
          delta: after - qty,
          balanceAfter: after,
          reason: StockReason.USAGE,
          refOrderId: order.id,
          byUserId,
          note: short > 0 ? `Short by ${short} ${need.unit.toLowerCase()}` : null,
        },
      });
      if (short > 0) shortages.push({ ingredient: need.name, unit: need.unit, needed: need.needed, short });
    }
    if (needs.size) this.lowStock.checkSoon();
    return shortages;
  }
}
