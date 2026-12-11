import {
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';
import { AuditService } from '../audit/audit.service.js';
import { CartService } from '../cart/cart.service.js';
import { InventoryService } from '../inventory/inventory.service.js';
import { emailTemplates, NotificationsService } from '../notifications/notifications.service.js';
import { AppError } from '../common/http-exception.filter.js';
import type { AuthUser } from '../common/auth-user.js';
import { isAdmin, scopeBranch } from '../common/branch-scope.js';
import { isUniqueViolation } from '../common/prisma-errors.js';
import { Prisma } from '../generated/prisma/client.js';
import {
  Fulfilment,
  OrderSource,
  OrderStatus,
  PaymentStatus,
  StockReason,
  UserRole,
} from '../generated/prisma/enums.js';
import {
  CancelOrderDto,
  CheckoutDto,
  ReportQueryDto,
  StaffOrderDto,
  StaffOrdersQueryDto,
  UpdateStatusDto,
} from './dto/order.dto.js';
import {
  canTransition,
  COD_LIMIT_PAISA,
  customerCanCancel,
  FINAL_STATUSES,
  isFinal,
  isWithinHours,
  karachiDayRange,
  karachiToday,
  MAX_SCHEDULE_DAYS,
  MIN_SCHEDULE_MINUTES,
} from './order-rules.js';

const ORDER_DETAIL = {
  branch: { select: { id: true, name: true, phone: true, address: true } },
  deliveryZone: { select: { id: true, name: true, estMinutes: true } },
  items: { orderBy: { id: 'asc' } },
  statusHistory: { orderBy: { changedAt: 'asc' } },
} satisfies Prisma.OrderInclude;

const ORDER_SUMMARY = {
  id: true,
  orderNo: true,
  status: true,
  fulfilment: true,
  totalPaisa: true,
  scheduledFor: true,
  createdAt: true,
  branch: { select: { id: true, name: true } },
  _count: { select: { items: true } },
} satisfies Prisma.OrderSelect;

interface DeliveryAddress {
  label: string;
  line1: string;
  area: string;
  city: string;
  lat: number | null;
  lng: number | null;
}

/** What `createOrder` needs, whether the customer or staff place the order. */
interface NewOrder {
  branchId: number;
  lines: { variantId: number; quantity: number }[];
  fulfilment: Fulfilment;
  scheduledFor?: string;
  notes?: string;
  address: DeliveryAddress | null;
  customer: { userId: number | null; name: string; phone: string | null; email: string | null };
  source: OrderSource;
  actor: AuthUser;
  idempotencyKey: string;
  ip?: string;
}

/** Generous limits so 50 parallel checkouts queue rather than time out. */
const TX_OPTIONS = { maxWait: 20_000, timeout: 20_000 };

@Injectable()
export class OrdersService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly cart: CartService,
    private readonly notifications: NotificationsService,
    private readonly inventory: InventoryService,
  ) {}

  /** The customer's email address, read inside the transaction. */
  private async customerEmail(tx: Prisma.TransactionClient, userId: number | null) {
    if (!userId) return null;
    const user = await tx.user.findUnique({ where: { id: userId }, select: { email: true } });
    return user?.email ?? null;
  }

  // ───────────────────────── Checkout (CU-07, CU-08) ─────────────────────────

  async checkout(user: AuthUser, data: CheckoutDto, idempotencyKey: string, ip?: string) {
    // BR-11: a retried request with the same key returns the same order.
    const existing = await this.prisma.order.findUnique({
      where: { idempotencyKey },
      include: ORDER_DETAIL,
    });
    if (existing) return this.replay(existing, user);

    try {
      const order = await this.prisma.$transaction(
        (tx) => this.placeOrder(tx, user, data, idempotencyKey, ip),
        TX_OPTIONS,
      );
      this.inventory.stockChanged();
      return { replayed: false, order };
    } catch (error) {
      // Two identical requests at the same moment: the loser reads the winner.
      if (isUniqueViolation(error)) {
        const winner = await this.prisma.order.findUnique({
          where: { idempotencyKey },
          include: ORDER_DETAIL,
        });
        if (winner) return this.replay(winner, user);
      }
      throw error;
    }
  }

  private replay(
    order: Prisma.OrderGetPayload<{ include: typeof ORDER_DETAIL }>,
    user: AuthUser,
  ) {
    // Whoever placed it (customer or staff) made the first status entry
    if (order.statusHistory[0]?.changedById !== user.sub) {
      throw new AppError(409, 'IDEMPOTENCY_KEY_REUSED', 'This request key has already been used.');
    }
    return { replayed: true, order };
  }

  /** CU-07: the customer's cart becomes an order. */
  private async placeOrder(
    tx: Prisma.TransactionClient,
    user: AuthUser,
    data: CheckoutDto,
    idempotencyKey: string,
    ip?: string,
  ) {
    const customer = await tx.user.findUniqueOrThrow({
      where: { id: user.sub },
      select: { name: true, phone: true, email: true },
    });

    const cart = await tx.cart.findUnique({ where: { userId: user.sub }, include: { items: true } });
    if (!cart || cart.items.length === 0) {
      throw new AppError(422, 'CART_EMPTY', 'Your cart is empty.');
    }
    if (!cart.branchId) {
      throw new AppError(422, 'BRANCH_REQUIRED', 'Please choose a branch before checking out.');
    }

    let address: DeliveryAddress | null = null;
    if (data.fulfilment === Fulfilment.DELIVERY) {
      const saved = await tx.address.findFirst({ where: { id: data.addressId, userId: user.sub } });
      if (!saved) throw new NotFoundException('Address not found.');
      address = { label: saved.label, line1: saved.line1, area: saved.area, city: saved.city, lat: saved.lat, lng: saved.lng };
    }

    const order = await this.createOrder(tx, {
      branchId: cart.branchId,
      lines: cart.items.map((i) => ({ variantId: i.variantId, quantity: i.quantity })),
      fulfilment: data.fulfilment,
      scheduledFor: data.scheduledFor,
      notes: data.notes,
      address,
      customer: { userId: user.sub, name: customer.name, phone: customer.phone, email: customer.email },
      source: OrderSource.WEB,
      actor: user,
      idempotencyKey,
      ip,
    });
    await tx.cartItem.deleteMany({ where: { cartId: cart.id } });
    return order;
  }

  /**
   * Everything an order must pass, whoever places it: menu and branch
   * checks, branch prices (BR-04/BR-07), timing and opening hours, delivery
   * area and minimum (BR-09), the cash limit, atomic stock (BR-02), stock
   * history, confirmation email and audit.
   */
  private async createOrder(tx: Prisma.TransactionClient, input: NewOrder) {
    const now = new Date();
    const branch = await tx.branch.findUnique({ where: { id: input.branchId } });
    if (!branch || !branch.isActive) {
      throw new AppError(422, 'BRANCH_REQUIRED', 'Please choose a branch before checking out.');
    }

    // Same item twice counts once; sorted by variant id so parallel orders
    // lock rows in the same order and can't deadlock (SRS §12.2).
    const merged = new Map<number, number>();
    for (const line of input.lines) merged.set(line.variantId, (merged.get(line.variantId) ?? 0) + line.quantity);
    const lines = [...merged.entries()].map(([variantId, quantity]) => ({ variantId, quantity })).sort((a, b) => a.variantId - b.variantId);

    const [variants, branchRows] = await Promise.all([
      tx.productVariant.findMany({
        where: { id: { in: lines.map((l) => l.variantId) } },
        include: { product: { include: { category: true } } },
      }),
      tx.branchProduct.findMany({
        where: { branchId: branch.id, variantId: { in: lines.map((l) => l.variantId) } },
      }),
    ]);

    // Menu checks and price snapshot (BR-04)
    const items = lines.map((line) => {
      const variant = variants.find((v) => v.id === line.variantId);
      const row = branchRows.find((r) => r.variantId === line.variantId);
      if (!variant) {
        throw new AppError(409, 'ITEM_UNAVAILABLE', `This item is not available at ${branch.name}.`, { variantId: line.variantId });
      }
      const { product } = variant;
      const name = `${product.name} (${variant.label})`;

      if (!product.isActive || !variant.isActive || !product.category.isActive || !row?.isAvailable) {
        throw new AppError(409, 'ITEM_UNAVAILABLE', `${name} is not available at ${branch.name}.`, {
          variantId: variant.id,
        });
      }

      const unitPricePaisa = row.priceOverridePaisa ?? variant.pricePaisa;
      return {
        variantId: variant.id,
        productId: product.id,
        nameSnapshot: product.name,
        variantLabel: variant.label,
        unitPricePaisa,
        qty: line.quantity,
        lineTotalPaisa: unitPricePaisa * line.quantity,
        isMadeToOrder: product.isMadeToOrder,
        leadTimeMinutes: product.isMadeToOrder ? product.leadTimeMinutes : 0,
        displayName: name,
      };
    });

    const subtotalPaisa = items.reduce((sum, i) => sum + i.lineTotalPaisa, 0);

    // Timing: ASAP or scheduled up to 7 days ahead; made-to-order lead time
    const leadMinutes = Math.max(0, ...items.map((i) => i.leadTimeMinutes));
    let scheduledFor: Date | null = null;

    if (input.scheduledFor) {
      scheduledFor = new Date(input.scheduledFor);
      const earliest = new Date(now.getTime() + Math.max(leadMinutes, MIN_SCHEDULE_MINUTES) * 60_000);
      const latest = new Date(now.getTime() + MAX_SCHEDULE_DAYS * 24 * 60 * 60_000);
      if (scheduledFor < earliest) {
        throw new AppError(422, 'SCHEDULE_TOO_SOON', `The earliest available time is ${earliest.toISOString()}.`, {
          earliest: earliest.toISOString(),
        });
      }
      if (scheduledFor > latest) {
        throw new AppError(422, 'SCHEDULE_TOO_FAR', `Orders can be scheduled up to ${MAX_SCHEDULE_DAYS} days ahead.`);
      }
      if (!isWithinHours(scheduledFor, branch.opensAt, branch.closesAt)) {
        throw new AppError(422, 'BRANCH_CLOSED', `${branch.name} is open ${branch.opensAt}–${branch.closesAt}. Please choose a time within opening hours.`);
      }
    } else {
      if (leadMinutes > 0) {
        throw new AppError(422, 'SCHEDULE_REQUIRED', `Some items are made to order and need ${Math.ceil(leadMinutes / 60)} hour(s) notice. Please choose a time.`, {
          leadMinutes,
        });
      }
      if (!isWithinHours(now, branch.opensAt, branch.closesAt)) {
        throw new AppError(422, 'BRANCH_CLOSED', `${branch.name} is closed now (open ${branch.opensAt}–${branch.closesAt}). Please schedule your order.`);
      }
    }

    // Delivery: address must be inside one of the branch's zones (BR-09)
    let deliveryFeePaisa = 0;
    let deliveryZoneId: number | null = null;
    let addressSnapshot: Prisma.InputJsonValue | undefined;

    if (input.fulfilment === Fulfilment.DELIVERY) {
      const address = input.address;
      if (!address) throw new AppError(422, 'ADDRESS_REQUIRED', 'A delivery address is required.');
      const zone = await tx.deliveryZone.findFirst({
        where: {
          branchId: branch.id,
          isActive: true,
          name: { equals: address.area.trim(), mode: 'insensitive' },
        },
      });
      if (!zone) {
        throw new AppError(422, 'OUTSIDE_DELIVERY_AREA', `${branch.name} does not deliver to ${address.area}. Choose pickup or another branch.`);
      }
      if (subtotalPaisa < zone.minOrderPaisa) {
        throw new AppError(422, 'BELOW_MINIMUM_ORDER', `The minimum order for delivery to ${zone.name} is Rs. ${zone.minOrderPaisa / 100}.`, {
          minOrderPaisa: zone.minOrderPaisa,
        });
      }

      deliveryFeePaisa = zone.feePaisa;
      deliveryZoneId = zone.id;
      addressSnapshot = { ...address, area: zone.name };
    }

    const totalPaisa = subtotalPaisa + deliveryFeePaisa;
    if (totalPaisa > COD_LIMIT_PAISA) {
      throw new AppError(422, 'COD_LIMIT_EXCEEDED', `Cash on delivery is available for orders up to Rs. ${COD_LIMIT_PAISA / 100}.`);
    }

    // BR-02: atomic conditional stock deduction. No "read, check, write".
    for (const item of items) {
      if (item.isMadeToOrder) continue;

      const updated = await tx.$executeRaw`
        UPDATE "BranchProduct"
        SET "stockQty" = "stockQty" - ${item.qty}, "updatedAt" = NOW()
        WHERE "branchId" = ${branch.id}
          AND "variantId" = ${item.variantId}
          AND "isAvailable" = true
          AND "stockQty" >= ${item.qty}`;

      if (updated === 0) {
        throw new AppError(409, 'SOLD_OUT', `${item.displayName} just sold out.`, {
          variantId: item.variantId,
        });
      }
    }

    const order = await tx.order.create({
      data: {
        userId: input.customer.userId,
        branchId: branch.id,
        source: input.source,
        fulfilment: input.fulfilment,
        status: OrderStatus.PLACED,
        subtotalPaisa,
        deliveryFeePaisa,
        totalPaisa,
        customerName: input.customer.name,
        customerPhone: input.customer.phone,
        addressSnapshot,
        deliveryZoneId,
        scheduledFor,
        notes: input.notes || null,
        idempotencyKey: input.idempotencyKey,
        items: {
          create: items.map(({ leadTimeMinutes: _l, displayName: _d, ...item }) => item),
        },
        statusHistory: {
          create: { toStatus: OrderStatus.PLACED, changedById: input.actor.sub },
        },
      },
      include: ORDER_DETAIL,
    });

    // Stock history (SRS §11): one SALE movement per stock-counted line
    for (const item of items) {
      if (item.isMadeToOrder) continue;
      await this.inventory.recordProduct(tx, {
        branchId: branch.id,
        variantId: item.variantId,
        delta: -item.qty,
        reason: StockReason.SALE,
        refOrderId: order.id,
        byUserId: input.actor.sub,
      });
    }

    // CU-13 / SY-01: confirmation email, sent by the outbox worker
    if (input.customer.email) {
      await this.notifications.enqueue(tx, { ...emailTemplates.orderPlaced(order), to: input.customer.email });
    }

    await this.audit.log(
      {
        actor: input.actor,
        action: 'CREATE',
        entity: 'Order',
        entityId: order.id,
        after: { orderNo: order.orderNo, branchId: branch.id, source: input.source, totalPaisa, items: order.items.length },
        ip: input.ip,
      },
      tx,
    );

    return order;
  }

  // ───────────────────────── Staff-entered orders (ST-05) ─────────────────────────

  /** A phone, WhatsApp or walk-in order typed in by branch staff. */
  async createStaffOrder(user: AuthUser, data: StaffOrderDto, idempotencyKey: string, branchQuery?: number, ip?: string) {
    const branchId = scopeBranch(user, branchQuery);
    if (!branchId) throw new AppError(422, 'BRANCH_REQUIRED', 'Choose a branch for this order.');

    const existing = await this.prisma.order.findUnique({ where: { idempotencyKey }, include: ORDER_DETAIL });
    if (existing) return this.replay(existing, user);

    try {
      const order = await this.prisma.$transaction(
        (tx) =>
          this.createOrder(tx, {
            branchId,
            lines: data.items,
            fulfilment: data.fulfilment,
            scheduledFor: data.scheduledFor,
            notes: data.notes,
            address: data.address ? { label: 'Given by phone', line1: data.address.line1, area: data.address.area, city: 'Lahore', lat: null, lng: null } : null,
            customer: {
              userId: null,
              name: data.customerName,
              phone: data.customerPhone || null,
              email: data.customerEmail || null,
            },
            source: data.source,
            actor: user,
            idempotencyKey,
            ip,
          }),
        TX_OPTIONS,
      );
      this.inventory.stockChanged();
      return { replayed: false, order };
    } catch (error) {
      if (isUniqueViolation(error)) {
        const winner = await this.prisma.order.findUnique({ where: { idempotencyKey }, include: ORDER_DETAIL });
        if (winner) return this.replay(winner, user);
      }
      throw error;
    }
  }

  // ───────────────────────── Reading orders ─────────────────────────

  /** CU-11: the customer's own order history. */
  findMine(user: AuthUser) {
    return this.prisma.order.findMany({
      where: { userId: user.sub },
      orderBy: { createdAt: 'desc' },
      take: 50,
      select: ORDER_SUMMARY,
    });
  }

  /**
   * Order detail with ownership checks: customers see their own orders,
   * staff their branch's, admins all. Anything else looks like a 404.
   */
  async findOne(user: AuthUser, id: number) {
    const order = await this.prisma.order.findUnique({
      where: { id },
      include: ORDER_DETAIL,
    });
    if (!order || !this.canSee(user, order)) {
      throw new NotFoundException('Order not found');
    }
    return order;
  }

  private canSee(user: AuthUser, order: { userId: number | null; branchId: number }) {
    if (isAdmin(user)) return true;
    if (user.role === UserRole.CUSTOMER) return order.userId === user.sub;
    return user.branchId !== null && order.branchId === user.branchId;
  }

  /** ST-01: the branch board. Staff always get their own branch only. */
  async findForBranch(user: AuthUser, query: StaffOrdersQueryDto) {
    const branchId = scopeBranch(user, query.branchId);

    let where: Prisma.OrderWhereInput;
    if (query.date) {
      const { start, end } = karachiDayRange(query.date);
      where = { createdAt: { gte: start, lt: end } };
    } else {
      // Default board: everything still in progress, plus today's finished orders
      const { start } = karachiDayRange(karachiToday());
      where = {
        OR: [
          { status: { notIn: FINAL_STATUSES } },
          { updatedAt: { gte: start } },
        ],
      };
    }

    const orders = await this.prisma.order.findMany({
      where: { ...where, branchId, status: query.status },
      orderBy: [{ scheduledFor: { sort: 'asc', nulls: 'first' } }, { createdAt: 'asc' }],
      take: 300,
      include: {
        branch: { select: { id: true, name: true } },
        items: {
          select: { nameSnapshot: true, variantLabel: true, qty: true, isMadeToOrder: true },
        },
      },
    });
    // ST-06: ingredients that ran short when each order started preparing
    const shortages = await this.inventory.shortagesFor(branchId ?? undefined, orders.map((o) => o.id));
    return orders.map((o) => ({ ...o, stockShortages: shortages.get(o.id) ?? [] }));
  }

  // ───────────────────────── Status changes (ST-02) ─────────────────────────

  async updateStatus(user: AuthUser, id: number, data: UpdateStatusDto) {
    const order = await this.findOne(user, id);
    if (user.role === UserRole.CUSTOMER) {
      throw new ForbiddenException('Customers cannot change order status');
    }

    if (!canTransition(order.fulfilment, order.status, data.status)) {
      throw new AppError(409, 'INVALID_TRANSITION', `An order that is ${order.status.replaceAll('_', ' ').toLowerCase()} cannot move to ${data.status.replaceAll('_', ' ').toLowerCase()}.`, {
        from: order.status,
        to: data.status,
      });
    }

    const completed =
      data.status === OrderStatus.DELIVERED || data.status === OrderStatus.COLLECTED;

    return this.prisma.$transaction(async (tx) => {
      // Conditional on the current status, so two staff tapping at once
      // can't both move the order.
      const moved = await tx.order.updateMany({
        where: { id, status: order.status },
        data: {
          status: data.status,
          // Cash is collected on delivery or pickup
          ...(completed ? { paymentStatus: PaymentStatus.PAID } : {}),
        },
      });
      if (moved.count === 0) {
        throw new AppError(409, 'ORDER_CHANGED', 'This order was just updated by someone else. Refresh and try again.');
      }

      await tx.orderStatusHistory.create({
        data: {
          orderId: id,
          fromStatus: order.status,
          toStatus: data.status,
          changedById: user.sub,
          note: data.note,
        },
      });

      // SRS §12.2: ingredients are used when baking starts
      const inventoryWarnings =
        data.status === OrderStatus.PREPARING
          ? await this.inventory.deductForOrder(tx, order, user.sub)
          : [];

      if (completed) {
        const to = await this.customerEmail(tx, order.userId);
        if (to) await this.notifications.enqueue(tx, { ...emailTemplates.orderCompleted(order), to });
      }

      await this.audit.log(
        {
          actor: user,
          action: 'STATUS_CHANGE',
          entity: 'Order',
          entityId: id,
          before: { status: order.status },
          after: { status: data.status, note: data.note },
        },
        tx,
      );

      const updated = await tx.order.findUniqueOrThrow({ where: { id }, include: ORDER_DETAIL });
      // Ingredients that ran out while preparing, so staff can act on it
      return { ...updated, inventoryWarnings };
    });
  }

  // ───────────────────────── Cancellation (CU-12, ST-07, BR-03) ─────────────────────────

  async cancel(user: AuthUser, id: number, data: CancelOrderDto) {
    const order = await this.findOne(user, id);
    const isCustomer = user.role === UserRole.CUSTOMER;

    if (isFinal(order.status)) {
      throw new AppError(409, 'CANNOT_CANCEL', 'This order is already completed or cancelled.');
    }
    if (isCustomer && !customerCanCancel(order.status)) {
      throw new AppError(409, 'CANNOT_CANCEL', 'This order is already being prepared. Please call the branch to cancel.');
    }
    if (!isCustomer && !data.reason) {
      throw new AppError(422, 'REASON_REQUIRED', 'Please give a reason for cancelling.');
    }

    // Stock goes back only if nothing was baked or packed yet.
    const returnStock = order.status === OrderStatus.PLACED;

    return this.prisma.$transaction(async (tx) => {
      const cancelled = await tx.order.updateMany({
        where: { id, status: order.status },
        data: {
          status: OrderStatus.CANCELLED,
          cancelledReason: data.reason ?? 'Cancelled by customer',
          cancelledById: user.sub,
        },
      });
      if (cancelled.count === 0) {
        throw new AppError(409, 'ORDER_CHANGED', 'This order was just updated. Refresh and try again.');
      }

      if (returnStock) {
        for (const item of order.items) {
          if (item.isMadeToOrder) continue;
          await tx.branchProduct.updateMany({
            where: { branchId: order.branchId, variantId: item.variantId },
            data: { stockQty: { increment: item.qty } },
          });
          await this.inventory.recordProduct(tx, {
            branchId: order.branchId,
            variantId: item.variantId,
            delta: item.qty,
            reason: StockReason.CANCEL_RETURN,
            refOrderId: id,
            byUserId: user.sub,
          });
        }
      }

      await tx.orderStatusHistory.create({
        data: {
          orderId: id,
          fromStatus: order.status,
          toStatus: OrderStatus.CANCELLED,
          changedById: user.sub,
          note: data.reason ?? 'Cancelled by customer',
        },
      });
      const to = await this.customerEmail(tx, order.userId);
      if (to) {
        await this.notifications.enqueue(tx, {
          ...emailTemplates.orderCancelled({ ...order, cancelledReason: data.reason ?? null }),
          to,
        });
      }

      await this.audit.log(
        {
          actor: user,
          action: 'CANCEL',
          entity: 'Order',
          entityId: id,
          before: { status: order.status },
          after: { status: OrderStatus.CANCELLED, reason: data.reason, stockReturned: returnStock },
        },
        tx,
      );

      return tx.order.findUniqueOrThrow({ where: { id }, include: ORDER_DETAIL });
    });
  }

  // ───────────────────────── Reorder (CU-11) ─────────────────────────

  /** Rebuilds the cart from a past order; items not available now are listed. */
  async reorder(user: AuthUser, id: number) {
    const order = await this.findOne(user, id);
    const cart = await this.cart.setBranch(user.sub, order.branchId).catch(() => null);
    if (!cart) {
      throw new AppError(409, 'BRANCH_UNAVAILABLE', `${order.branch.name} is not taking orders right now.`);
    }

    const skipped: string[] = [];
    for (const item of order.items) {
      try {
        await this.cart.addToCart(user.sub, item.variantId, item.qty);
      } catch {
        skipped.push(`${item.nameSnapshot} (${item.variantLabel})`);
      }
    }

    return { cart: await this.cart.getCart(user.sub), skipped };
  }

  // ───────────────────────── Admin dashboard (AD-04) ─────────────────────────

  async summary(query: ReportQueryDto) {
    const day = query.date ?? karachiToday();
    const { start, end } = karachiDayRange(day);
    const inDay = {
      createdAt: { gte: start, lt: end },
      branchId: query.branchId,
    } satisfies Prisma.OrderWhereInput;

    const [branches, byBranch, byStatus, cancelled, topItems] = await Promise.all([
      this.prisma.branch.findMany({ orderBy: { id: 'asc' }, select: { id: true, name: true } }),
      this.prisma.order.groupBy({
        by: ['branchId'],
        where: { ...inDay, status: { not: OrderStatus.CANCELLED } },
        _count: { _all: true },
        _sum: { totalPaisa: true },
      }),
      this.prisma.order.groupBy({
        by: ['status'],
        where: inDay,
        _count: { _all: true },
      }),
      this.prisma.order.findMany({
        where: { ...inDay, status: OrderStatus.CANCELLED },
        orderBy: { updatedAt: 'desc' },
        select: {
          id: true,
          orderNo: true,
          cancelledReason: true,
          totalPaisa: true,
          branch: { select: { name: true } },
        },
      }),
      this.prisma.orderItem.groupBy({
        by: ['productId', 'nameSnapshot'],
        where: { order: { ...inDay, status: { not: OrderStatus.CANCELLED } } },
        _sum: { qty: true, lineTotalPaisa: true },
        orderBy: { _sum: { qty: 'desc' } },
        take: 10,
      }),
    ]);

    const sales = branches
      .filter((b) => !query.branchId || b.id === query.branchId)
      .map((b) => {
        const row = byBranch.find((r) => r.branchId === b.id);
        return {
          branchId: b.id,
          branchName: b.name,
          orders: row?._count._all ?? 0,
          salesPaisa: row?._sum.totalPaisa ?? 0,
        };
      });

    return {
      date: day,
      totals: {
        orders: sales.reduce((n, s) => n + s.orders, 0),
        salesPaisa: sales.reduce((n, s) => n + s.salesPaisa, 0),
        cancelled: cancelled.length,
      },
      salesByBranch: sales,
      ordersByStatus: Object.fromEntries(byStatus.map((s) => [s.status, s._count._all])),
      cancelledOrders: cancelled,
      bestSellers: topItems.map((t) => ({
        productId: t.productId,
        name: t.nameSnapshot,
        qty: t._sum.qty ?? 0,
        salesPaisa: t._sum.lineTotalPaisa ?? 0,
      })),
    };
  }
}
