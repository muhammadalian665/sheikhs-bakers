import request from 'supertest';
import { randomUUID } from 'node:crypto';
import {
  API,
  checkout,
  createApp,
  createBranch,
  createProduct,
  fillCart,
  userWithToken,
  type Ctx,
} from './helpers.js';
import { UserRole } from '../src/generated/prisma/enums.js';

describe('Orders, stock safety and branch scoping (e2e)', () => {
  let ctx: Ctx;
  let server: ReturnType<Ctx['app']['getHttpServer']>;

  beforeAll(async () => {
    ctx = await createApp();
    server = ctx.app.getHttpServer();
  });
  afterAll(() => ctx.app.close());

  const stockOf = async (branchId: number, variantId: number) =>
    (await ctx.prisma.branchProduct.findUniqueOrThrow({
      where: { branchId_variantId: { branchId, variantId } },
    })).stockQty;

  describe('checkout (CU-07, CU-08, BR-04, BR-11)', () => {
    it('places a pickup order, deducts stock, snapshots prices and empties the cart', async () => {
      const branch = await createBranch(ctx, 'Pickup');
      const { variant } = await createProduct(ctx, { name: 'Brownie', pricePaisa: 18000, stock: 10, branchIds: [branch.id] });
      const { token } = await userWithToken(ctx);
      await fillCart(ctx, token, branch.id, variant.id, 3);

      const res = await checkout(ctx, token, { fulfilment: 'PICKUP' }).expect(201);
      expect(res.body).toMatchObject({
        status: 'PLACED',
        paymentMethod: 'COD',
        subtotalPaisa: 54000,
        deliveryFeePaisa: 0,
        totalPaisa: 54000,
      });
      expect(res.body.orderNo).toMatch(/^SB-\d{6}$/);
      expect(res.body.statusHistory).toHaveLength(1);
      expect(await stockOf(branch.id, variant.id)).toBe(7);

      // BR-04: later price changes don't touch the order
      await ctx.prisma.productVariant.update({ where: { id: variant.id }, data: { pricePaisa: 99999 } });
      const again = await request(server).get(`${API}/orders/${res.body.id}`).auth(token, { type: 'bearer' }).expect(200);
      expect(again.body.items[0].unitPricePaisa).toBe(18000);

      const cart = await request(server).get(`${API}/cart`).auth(token, { type: 'bearer' }).expect(200);
      expect(cart.body.items).toHaveLength(0);
    });

    it('requires an Idempotency-Key header', async () => {
      const { token } = await userWithToken(ctx);
      const res = await checkout(ctx, token, { fulfilment: 'PICKUP' }, null).expect(400);
      expect(res.body.error.code).toBe('IDEMPOTENCY_KEY_REQUIRED');
    });

    it('returns the same order for a retried request and never double-charges stock', async () => {
      const branch = await createBranch(ctx, 'Retry');
      const { variant } = await createProduct(ctx, { name: 'Rusk', pricePaisa: 20000, stock: 5, branchIds: [branch.id] });
      const { token } = await userWithToken(ctx);
      await fillCart(ctx, token, branch.id, variant.id, 1);

      const key = randomUUID();
      const [a, b] = await Promise.all([
        checkout(ctx, token, { fulfilment: 'PICKUP' }, key),
        checkout(ctx, token, { fulfilment: 'PICKUP' }, key),
      ]);
      const third = await checkout(ctx, token, { fulfilment: 'PICKUP' }, key).expect(200);

      expect([a.status, b.status].sort((x, y) => x - y)).toEqual([200, 201]);
      expect(a.body.id).toBe(b.body.id);
      expect(third.body.id).toBe(a.body.id);
      expect(await ctx.prisma.order.count({ where: { idempotencyKey: key } })).toBe(1);
      expect(await stockOf(branch.id, variant.id)).toBe(4);
    });

    it('charges the zone fee for delivery and refuses areas outside the zones (BR-09)', async () => {
      const branch = await createBranch(ctx, 'Delivery');
      const zone = branch.deliveryZones[0];
      const { variant } = await createProduct(ctx, { name: 'Fruit Cake', pricePaisa: 120000, stock: 5, branchIds: [branch.id] });
      const { token } = await userWithToken(ctx);

      const outside = await request(server).post(`${API}/me/addresses`).auth(token, { type: 'bearer' })
        .send({ label: 'Work', line1: '1 Mall Road', area: 'Somewhere Else', city: 'Lahore' }).expect(201);
      const inside = await request(server).post(`${API}/me/addresses`).auth(token, { type: 'bearer' })
        .send({ label: 'Home', line1: '12 Street 4', area: zone.name.toUpperCase(), city: 'Lahore' }).expect(201);

      await fillCart(ctx, token, branch.id, variant.id, 1);

      const refused = await checkout(ctx, token, { fulfilment: 'DELIVERY', addressId: outside.body.id }).expect(422);
      expect(refused.body.error.code).toBe('OUTSIDE_DELIVERY_AREA');

      const ok = await checkout(ctx, token, { fulfilment: 'DELIVERY', addressId: inside.body.id }).expect(201);
      expect(ok.body).toMatchObject({ subtotalPaisa: 120000, deliveryFeePaisa: 15000, totalPaisa: 135000 });
      expect(ok.body.addressSnapshot.line1).toBe('12 Street 4');
    });

    it('enforces the delivery minimum and the cash-on-delivery limit', async () => {
      const branch = await createBranch(ctx, 'Limits');
      const { token } = await userWithToken(ctx);
      const address = await request(server).post(`${API}/me/addresses`).auth(token, { type: 'bearer' })
        .send({ label: 'Home', line1: '1 Road', area: branch.deliveryZones[0].name, city: 'Lahore' }).expect(201);

      const small = await createProduct(ctx, { name: 'Bun', pricePaisa: 5000, stock: 5, branchIds: [branch.id] });
      await fillCart(ctx, token, branch.id, small.variant.id, 1);
      const below = await checkout(ctx, token, { fulfilment: 'DELIVERY', addressId: address.body.id }).expect(422);
      expect(below.body.error.code).toBe('BELOW_MINIMUM_ORDER');

      await request(server).delete(`${API}/cart`).auth(token, { type: 'bearer' }).expect(200);
      const big = await createProduct(ctx, { name: 'Wedding Cake', pricePaisa: 900000, stock: 5, branchIds: [branch.id] });
      await fillCart(ctx, token, branch.id, big.variant.id, 2);
      const over = await checkout(ctx, token, { fulfilment: 'PICKUP' }).expect(422);
      expect(over.body.error.code).toBe('COD_LIMIT_EXCEEDED');
    });

    it('requires a scheduled time with enough notice for made-to-order items (BR-08)', async () => {
      const branch = await createBranch(ctx, 'Custom');
      const { variant } = await createProduct(ctx, {
        name: 'Custom Cake', pricePaisa: 450000, stock: 0, branchIds: [branch.id], madeToOrder: true,
      });
      const { token } = await userWithToken(ctx);
      await fillCart(ctx, token, branch.id, variant.id, 1);

      const asap = await checkout(ctx, token, { fulfilment: 'PICKUP' }).expect(422);
      expect(asap.body.error.code).toBe('SCHEDULE_REQUIRED');

      const tooSoon = new Date(Date.now() + 2 * 60 * 60_000).toISOString();
      const soon = await checkout(ctx, token, { fulfilment: 'PICKUP', scheduledFor: tooSoon }).expect(422);
      expect(soon.body.error.code).toBe('SCHEDULE_TOO_SOON');

      const tomorrow = new Date(Date.now() + 25 * 60 * 60_000).toISOString();
      await checkout(ctx, token, { fulfilment: 'PICKUP', scheduledFor: tomorrow }).expect(201);
    });

    it('refuses an item switched off at the branch (BR-12)', async () => {
      const branch = await createBranch(ctx, 'Switched Off');
      const { variant } = await createProduct(ctx, { name: 'Donut', pricePaisa: 9000, stock: 9, branchIds: [branch.id] });
      const { token } = await userWithToken(ctx);
      await fillCart(ctx, token, branch.id, variant.id, 1);
      await ctx.prisma.branchProduct.update({
        where: { branchId_variantId: { branchId: branch.id, variantId: variant.id } },
        data: { isAvailable: false },
      });

      const res = await checkout(ctx, token, { fulfilment: 'PICKUP' }).expect(409);
      expect(res.body.error.code).toBe('ITEM_UNAVAILABLE');
    });
  });

  describe('the last cake (BR-02)', () => {
    it('50 customers race for 1 cake: exactly one order succeeds', async () => {
      const branch = await createBranch(ctx, 'Last Cake');
      const { variant } = await createProduct(ctx, { name: 'Last Chocolate Cake', pricePaisa: 250000, stock: 1, branchIds: [branch.id] });

      const customers = await Promise.all(Array.from({ length: 50 }, () => userWithToken(ctx)));
      for (const c of customers) await fillCart(ctx, c.token, branch.id, variant.id, 1);

      const results = await Promise.all(customers.map((c) => checkout(ctx, c.token, { fulfilment: 'PICKUP' })));
      const statuses = results.map((r) => r.status);

      expect(statuses.filter((s) => s === 201)).toHaveLength(1);
      expect(statuses.filter((s) => s === 409)).toHaveLength(49);
      expect(results.find((r) => r.status === 409)!.body.error).toMatchObject({
        code: 'SOLD_OUT',
        message: expect.stringContaining('just sold out'),
      });
      expect(await stockOf(branch.id, variant.id)).toBe(0);
      expect(await ctx.prisma.order.count({ where: { branchId: branch.id } })).toBe(1);
    });
  });

  describe('staff board and branch scoping (ST-01, ST-02, ADR-3)', () => {
    async function placedOrder(fulfilment: 'PICKUP' | 'DELIVERY' = 'PICKUP') {
      const branch = await createBranch(ctx, 'Board');
      const { variant } = await createProduct(ctx, { name: 'Pastry', pricePaisa: 15000, stock: 10, branchIds: [branch.id] });
      const customer = await userWithToken(ctx);
      await fillCart(ctx, customer.token, branch.id, variant.id, 2);
      const order = await checkout(ctx, customer.token, { fulfilment }).expect(201);
      return { branch, variant, customer, order: order.body };
    }

    it('shows staff their own branch only and hides other branches’ orders', async () => {
      const { branch, order } = await placedOrder();
      const other = await createBranch(ctx, 'Other');
      const mine = await userWithToken(ctx, UserRole.BRANCH_STAFF, branch.id);
      const theirs = await userWithToken(ctx, UserRole.BRANCH_STAFF, other.id);

      const board = await request(server).get(`${API}/staff/orders`).auth(mine.token, { type: 'bearer' }).expect(200);
      expect(board.body.map((o: { id: number }) => o.id)).toContain(order.id);

      // Asking for another branch via the query is ignored for staff
      const sneaky = await request(server).get(`${API}/staff/orders?branchId=${branch.id}`)
        .auth(theirs.token, { type: 'bearer' }).expect(200);
      expect(sneaky.body.map((o: { id: number }) => o.id)).not.toContain(order.id);

      await request(server).get(`${API}/orders/${order.id}`).auth(theirs.token, { type: 'bearer' }).expect(404);
      await request(server).patch(`${API}/staff/orders/${order.id}/status`).auth(theirs.token, { type: 'bearer' })
        .send({ status: 'PREPARING' }).expect(404);
    });

    it('hides one customer’s order from another customer', async () => {
      const { order } = await placedOrder();
      const stranger = await userWithToken(ctx);
      await request(server).get(`${API}/orders/${order.id}`).auth(stranger.token, { type: 'bearer' }).expect(404);
    });

    it('moves an order only along allowed steps and records each change (BR-05)', async () => {
      const { branch, order, customer } = await placedOrder('PICKUP');
      const staff = await userWithToken(ctx, UserRole.BRANCH_STAFF, branch.id);
      const move = (status: string) =>
        request(server).patch(`${API}/staff/orders/${order.id}/status`).auth(staff.token, { type: 'bearer' }).send({ status });

      const skip = await move('COLLECTED').expect(409);
      expect(skip.body.error.code).toBe('INVALID_TRANSITION');
      await move('OUT_FOR_DELIVERY').expect(409); // delivery step on a pickup order

      await move('PREPARING').expect(200);
      await move('READY_FOR_PICKUP').expect(200);
      const done = await move('COLLECTED').expect(200);

      expect(done.body.paymentStatus).toBe('PAID');
      expect(done.body.statusHistory.map((h: { toStatus: string }) => h.toStatus)).toEqual([
        'PLACED', 'PREPARING', 'READY_FOR_PICKUP', 'COLLECTED',
      ]);

      // CU-10: the customer sees the same status
      const seen = await request(server).get(`${API}/orders/${order.id}`).auth(customer.token, { type: 'bearer' }).expect(200);
      expect(seen.body.status).toBe('COLLECTED');

      // Customers can't move orders
      await request(server).patch(`${API}/staff/orders/${order.id}/status`).auth(customer.token, { type: 'bearer' })
        .send({ status: 'PREPARING' }).expect(403);
    });

    it('lets staff toggle availability and stock but not prices (BR-07)', async () => {
      const { branch, variant } = await placedOrder();
      const staff = await userWithToken(ctx, UserRole.BRANCH_STAFF, branch.id);

      await request(server).patch(`${API}/staff/products/${variant.id}`).auth(staff.token, { type: 'bearer' })
        .send({ isAvailable: false, stockQty: 3 }).expect(200);
      await request(server).patch(`${API}/staff/products/${variant.id}`).auth(staff.token, { type: 'bearer' })
        .send({ priceOverridePaisa: 100 }).expect(403);

      const row = await ctx.prisma.branchProduct.findUniqueOrThrow({
        where: { branchId_variantId: { branchId: branch.id, variantId: variant.id } },
      });
      expect(row).toMatchObject({ isAvailable: false, stockQty: 3, priceOverridePaisa: null });
    });
  });

  describe('cancellation (CU-12, ST-07, BR-03)', () => {
    it('lets a customer cancel while PLACED and returns the stock', async () => {
      const branch = await createBranch(ctx, 'Cancel');
      const { variant } = await createProduct(ctx, { name: 'Eclair', pricePaisa: 12000, stock: 5, branchIds: [branch.id] });
      const { token } = await userWithToken(ctx);
      await fillCart(ctx, token, branch.id, variant.id, 2);
      const order = await checkout(ctx, token, { fulfilment: 'PICKUP' }).expect(201);
      expect(await stockOf(branch.id, variant.id)).toBe(3);

      const res = await request(server).post(`${API}/orders/${order.body.id}/cancel`).auth(token, { type: 'bearer' }).send({}).expect(200);
      expect(res.body.status).toBe('CANCELLED');
      expect(await stockOf(branch.id, variant.id)).toBe(5);
    });

    it('stops customers cancelling once preparing; staff must give a reason', async () => {
      const branch = await createBranch(ctx, 'Late Cancel');
      const { variant } = await createProduct(ctx, { name: 'Pie', pricePaisa: 40000, stock: 5, branchIds: [branch.id] });
      const customer = await userWithToken(ctx);
      const staff = await userWithToken(ctx, UserRole.BRANCH_STAFF, branch.id);
      await fillCart(ctx, customer.token, branch.id, variant.id, 1);
      const order = await checkout(ctx, customer.token, { fulfilment: 'PICKUP' }).expect(201);

      await request(server).patch(`${API}/staff/orders/${order.body.id}/status`).auth(staff.token, { type: 'bearer' })
        .send({ status: 'PREPARING' }).expect(200);

      const late = await request(server).post(`${API}/orders/${order.body.id}/cancel`).auth(customer.token, { type: 'bearer' }).send({}).expect(409);
      expect(late.body.error.code).toBe('CANNOT_CANCEL');

      const noReason = await request(server).post(`${API}/orders/${order.body.id}/cancel`).auth(staff.token, { type: 'bearer' }).send({}).expect(422);
      expect(noReason.body.error.code).toBe('REASON_REQUIRED');

      const ok = await request(server).post(`${API}/orders/${order.body.id}/cancel`).auth(staff.token, { type: 'bearer' })
        .send({ reason: 'Customer called to cancel' }).expect(200);
      expect(ok.body.cancelledReason).toBe('Customer called to cancel');
      // Already being prepared, so stock is not returned
      expect(await stockOf(branch.id, variant.id)).toBe(4);
    });
  });

  describe('history, reorder and admin dashboard (CU-11, AD-04, AD-07)', () => {
    it('lists the customer’s orders and rebuilds the cart from an old order', async () => {
      const branch = await createBranch(ctx, 'Reorder');
      const { variant } = await createProduct(ctx, { name: 'Bread', pricePaisa: 22000, stock: 10, branchIds: [branch.id] });
      const { token } = await userWithToken(ctx);
      await fillCart(ctx, token, branch.id, variant.id, 2);
      const order = await checkout(ctx, token, { fulfilment: 'PICKUP' }).expect(201);

      const mine = await request(server).get(`${API}/orders/me`).auth(token, { type: 'bearer' }).expect(200);
      expect(mine.body[0].id).toBe(order.body.id);

      const again = await request(server).post(`${API}/orders/${order.body.id}/reorder`).auth(token, { type: 'bearer' }).expect(200);
      expect(again.body.skipped).toEqual([]);
      expect(again.body.cart.items[0]).toMatchObject({ variantId: variant.id, quantity: 2 });
    });

    it('gives the owner sales per branch, and keeps staff out', async () => {
      const branch = await createBranch(ctx, 'Report');
      const { variant } = await createProduct(ctx, { name: 'Cookie', pricePaisa: 5000, stock: 50, branchIds: [branch.id] });
      const { token } = await userWithToken(ctx);
      await fillCart(ctx, token, branch.id, variant.id, 4);
      await checkout(ctx, token, { fulfilment: 'PICKUP' }).expect(201);

      const admin = await userWithToken(ctx, UserRole.ADMIN);
      const summary = await request(server).get(`${API}/admin/reports/summary?branchId=${branch.id}`)
        .auth(admin.token, { type: 'bearer' }).expect(200);
      expect(summary.body.salesByBranch).toEqual([
        { branchId: branch.id, branchName: branch.name, orders: 1, salesPaisa: 20000 },
      ]);
      expect(summary.body.bestSellers[0].qty).toBe(4);

      const audit = await request(server).get(`${API}/admin/audit-logs?entity=Order`).auth(admin.token, { type: 'bearer' }).expect(200);
      expect(audit.body.length).toBeGreaterThan(0);

      const staff = await userWithToken(ctx, UserRole.BRANCH_STAFF, branch.id);
      await request(server).get(`${API}/admin/reports/summary`).auth(staff.token, { type: 'bearer' }).expect(403);
    });

    it('gives branch managers their own branch report only (SRS §3)', async () => {
      const mine = await createBranch(ctx, 'Manager Mine');
      const other = await createBranch(ctx, 'Manager Other');
      const { variant } = await createProduct(ctx, { name: 'Bun', pricePaisa: 5000, stock: 50, branchIds: [mine.id, other.id] });

      const a = await userWithToken(ctx);
      await fillCart(ctx, a.token, mine.id, variant.id, 2);
      await checkout(ctx, a.token, { fulfilment: 'PICKUP' }).expect(201);
      const b = await userWithToken(ctx);
      await fillCart(ctx, b.token, other.id, variant.id, 5);
      await checkout(ctx, b.token, { fulfilment: 'PICKUP' }).expect(201);

      const manager = await userWithToken(ctx, UserRole.BRANCH_MANAGER, mine.id);
      const report = await request(server).get(`${API}/staff/reports/summary`)
        .auth(manager.token, { type: 'bearer' }).expect(200);
      expect(report.body.salesByBranch).toEqual([
        { branchId: mine.id, branchName: mine.name, orders: 1, salesPaisa: 10000 },
      ]);

      // Asking for another branch is ignored: still their own
      const sneaky = await request(server).get(`${API}/staff/reports/summary?branchId=${other.id}`)
        .auth(manager.token, { type: 'bearer' }).expect(200);
      expect(sneaky.body.salesByBranch.map((r: { branchId: number }) => r.branchId)).toEqual([mine.id]);

      const staff = await userWithToken(ctx, UserRole.BRANCH_STAFF, mine.id);
      await request(server).get(`${API}/staff/reports/summary`).auth(staff.token, { type: 'bearer' }).expect(403);
      await request(server).get(`${API}/staff/reports/summary`).auth(a.token, { type: 'bearer' }).expect(403);
    });

    it('keeps the audit log append-only at the database level', async () => {
      const entry = await ctx.prisma.auditLog.findFirstOrThrow();
      await expect(
        ctx.prisma.auditLog.update({ where: { id: entry.id }, data: { action: 'TAMPERED' } }),
      ).rejects.toThrow(/append-only/);
    });
  });
});
