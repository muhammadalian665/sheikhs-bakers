import { Injectable, Logger } from '@nestjs/common';
import { Interval } from '@nestjs/schedule';
import { PrismaService } from '../prisma/prisma.service.js';
import { NotificationsService } from '../notifications/notifications.service.js';
import { UserRole } from '../generated/prisma/enums.js';
import { env } from '../config/env.js';

/** SY-02: at most one alert per item per day. */
const QUIET_HOURS = 24;
/** Longest list one email shows; the rest are counted and linked. */
const MAX_LISTED = 40;

interface LowRow {
  kind: 'ingredient' | 'product';
  branchId: number;
  branch: string;
  itemId: number;
  name: string;
  qty: number;
  threshold: number;
  unit: string;
}

/**
 * SY-02: emails the owner when an ingredient or product falls to its
 * low-stock threshold, at most once per item per 24 hours. Runs every
 * 15 minutes and shortly after any stock change (SRS §17 stock:low-check).
 */
@Injectable()
export class LowStockService {
  private readonly logger = new Logger(LowStockService.name);
  private timer?: NodeJS.Timeout;

  constructor(
    private readonly prisma: PrismaService,
    private readonly notifications: NotificationsService,
  ) {}

  @Interval(15 * 60_000)
  async scheduled() {
    if (process.env.NODE_ENV === 'test') return;
    await this.checkAndAlert().catch((e) => this.logger.error('Low-stock check failed', e instanceof Error ? e.stack : e));
  }

  /** Runs a check a moment after a stock change (batched, never blocks the request). */
  checkSoon() {
    if (process.env.NODE_ENV === 'test' || this.timer) return;
    this.timer = setTimeout(() => {
      this.timer = undefined;
      void this.checkAndAlert().catch((e) => this.logger.error('Low-stock check failed', e instanceof Error ? e.stack : e));
    }, 2_000);
    this.timer.unref();
  }

  /** Finds newly low items, emails the admins once, and marks them alerted. Returns how many items. */
  async checkAndAlert(): Promise<number> {
    const quietSince = new Date(Date.now() - QUIET_HOURS * 3_600_000);

    const ingredients = await this.prisma.branchIngredientStock.findMany({
      where: {
        lowThreshold: { gt: 0 },
        ingredient: { isActive: true },
        branch: { isActive: true },
        OR: [{ lastAlertAt: null }, { lastAlertAt: { lt: quietSince } }],
      },
      include: { ingredient: true, branch: { select: { name: true } } },
    });
    const products = await this.prisma.branchProduct.findMany({
      where: {
        lowThreshold: { gt: 0 },
        isAvailable: true,
        branch: { isActive: true },
        variant: { isActive: true, product: { isActive: true, isMadeToOrder: false } },
        OR: [{ lastAlertAt: null }, { lastAlertAt: { lt: quietSince } }],
      },
      include: { variant: { include: { product: { select: { name: true } } } }, branch: { select: { name: true } } },
    });

    const low: LowRow[] = [
      ...ingredients
        .filter((r) => r.qty <= r.lowThreshold)
        .map((r) => ({
          kind: 'ingredient' as const,
          branchId: r.branchId,
          branch: r.branch.name,
          itemId: r.ingredientId,
          name: r.ingredient.name,
          qty: r.qty,
          threshold: r.lowThreshold,
          unit: r.ingredient.unit.toLowerCase(),
        })),
      ...products
        .filter((r) => r.stockQty <= r.lowThreshold)
        .map((r) => ({
          kind: 'product' as const,
          branchId: r.branchId,
          branch: r.branch.name,
          itemId: r.variantId,
          name: `${r.variant.product.name} (${r.variant.label})`,
          qty: r.stockQty,
          threshold: r.lowThreshold,
          unit: 'pcs',
        })),
    ];
    if (low.length === 0) return 0;

    const admins = await this.prisma.user.findMany({
      where: { role: UserRole.ADMIN, isActive: true },
      select: { email: true },
    });

    // Emptiest first (by share of its alert level), and keep the email readable.
    const listed = [...low].sort((a, b) => a.qty / a.threshold - b.qty / b.threshold).slice(0, MAX_LISTED);
    const hidden = low.length - listed.length;

    await this.prisma.$transaction(async (tx) => {
      const body = [
        'These items are at or below their low-stock level:',
        '',
        ...[...new Set(listed.map((l) => l.branch))].flatMap((branch) => [
          `${branch}:`,
          ...listed
            .filter((l) => l.branch === branch)
            .map((l) => `  ${l.name}: ${l.qty} ${l.unit} left (alert at ${l.threshold})`),
          '',
        ]),
        ...(hidden > 0 ? [`…and ${hidden} more.`, ''] : []),
        `Stock and history: ${env().PUBLIC_WEB_URL}/admin/inventory`,
        '',
        "Sheikh's Bakers",
      ].join('\n');
      // One statement per table, however many admins or items there are.
      await this.notifications.enqueueMany(
        tx,
        admins.map((admin) => ({
          type: 'LOW_STOCK',
          to: admin.email,
          subject: `Low stock: ${low.length === 1 ? '1 item needs' : `${low.length} items need`} restocking`,
          body,
        })),
      );
      const now = new Date();
      const ingredientKeys = low.filter((l) => l.kind === 'ingredient');
      const productKeys = low.filter((l) => l.kind === 'product');
      if (ingredientKeys.length > 0) {
        await tx.branchIngredientStock.updateMany({
          where: { OR: ingredientKeys.map((l) => ({ branchId: l.branchId, ingredientId: l.itemId })) },
          data: { lastAlertAt: now },
        });
      }
      if (productKeys.length > 0) {
        await tx.branchProduct.updateMany({
          where: { OR: productKeys.map((l) => ({ branchId: l.branchId, variantId: l.itemId })) },
          data: { lastAlertAt: now },
        });
      }
    });
    return low.length;
  }
}
