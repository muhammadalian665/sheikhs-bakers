import request from 'supertest';
import { API, checkout, createApp, createBranch, createProduct, fillCart, run, userWithToken, type Ctx } from './helpers.js';
import { UserRole } from '../src/generated/prisma/enums.js';
import { LowStockService } from '../src/inventory/low-stock.service.js';

describe('Inventory, recipes and low-stock alerts (AD-05, ST-06, SY-02)', () => {
  let ctx: Ctx;
  let server: ReturnType<Ctx['app']['getHttpServer']>;
  let admin: Awaited<ReturnType<typeof userWithToken>>;

  beforeAll(async () => {
    ctx = await createApp();
    server = ctx.app.getHttpServer();
    admin = await userWithToken(ctx, UserRole.ADMIN);
  });
  afterAll(() => ctx.app.close());

  let n = 0;
  async function ingredient(name: string, unit: 'G' | 'ML' | 'PCS') {
    const res = await request(server).post(`${API}/admin/inventory/ingredients`).auth(admin.token, { type: 'bearer' })
      .send({ name: `${name} ${run} ${++n}`, unit }).expect(201);
    return res.body as { id: number; name: string };
  }

  /** A branch with staff, a cake whose recipe uses flour and eggs, and stock received. */
  async function bakery() {
    const branch = await createBranch(ctx, 'Kitchen');
    const staff = await userWithToken(ctx, UserRole.BRANCH_STAFF, branch.id);
    const { variant } = await createProduct(ctx, { name: 'Sponge', pricePaisa: 100000, stock: 20, branchIds: [branch.id] });
    const flour = await ingredient('Flour', 'G');
    const eggs = await ingredient('Eggs', 'PCS');

    await request(server).put(`${API}/admin/inventory/recipes/${variant.id}`).auth(admin.token, { type: 'bearer' })
      .send({ items: [{ ingredientId: flour.id, qtyPerUnit: 250 }, { ingredientId: eggs.id, qtyPerUnit: 2 }] }).expect(200);

    const receive = (ingredientId: number, qty: number) =>
      request(server).post(`${API}/staff/inventory/movements`).auth(staff.token, { type: 'bearer' })
        .send({ ingredientId, kind: 'RECEIVED', qty }).expect(201);
    await receive(flour.id, 1000);
    await receive(eggs.id, 3);

    return { branch, staff, variant, flour, eggs };
  }

  async function orderAndPrepare(k: Awaited<ReturnType<typeof bakery>>, qty: number) {
    const customer = await userWithToken(ctx);
    await fillCart(ctx, customer.token, k.branch.id, k.variant.id, qty);
    const order = await checkout(ctx, customer.token, { fulfilment: 'PICKUP' }).expect(201);
    const prepared = await request(server).patch(`${API}/staff/orders/${order.body.id}/status`)
      .auth(k.staff.token, { type: 'bearer' }).send({ status: 'PREPARING' }).expect(200);
    return { order: order.body, prepared: prepared.body, customer };
  }

  const stockOf = async (k: { staff: { token: string } }, ingredientId: number) => {
    const res = await request(server).get(`${API}/staff/inventory`).auth(k.staff.token, { type: 'bearer' }).expect(200);
    return res.body.find((r: { ingredientId: number }) => r.ingredientId === ingredientId);
  };

  it('uses recipe ingredients when an order starts preparing, and warns when something runs out', async () => {
    const k = await bakery();
    const { order, prepared } = await orderAndPrepare(k, 2);

    // 2 cakes × 250 g flour = 500 g used; 2 × 2 eggs = 4 needed but only 3 in stock
    expect((await stockOf(k, k.flour.id)).qty).toBe(500);
    expect((await stockOf(k, k.eggs.id)).qty).toBe(0);
    expect(prepared.inventoryWarnings).toEqual([
      { ingredient: k.eggs.name, unit: 'PCS', needed: 4, short: 1 },
    ]);

    const history = await request(server).get(`${API}/staff/inventory/movements`).auth(k.staff.token, { type: 'bearer' }).expect(200);
    const usage = history.body.filter((m: { reason: string; refOrderId: number }) => m.reason === 'USAGE' && m.refOrderId === order.id);
    expect(usage).toHaveLength(2);
    expect(usage.find((m: { item: string }) => m.item === k.eggs.name)).toMatchObject({ delta: -3, balanceAfter: 0, note: 'Short by 1 pcs' });

    // The board keeps showing the shortage on the order card
    const board = await request(server).get(`${API}/staff/orders`).auth(k.staff.token, { type: 'bearer' }).expect(200);
    expect(board.body.find((o: { id: number }) => o.id === order.id).stockShortages).toEqual([`${k.eggs.name}: short by 1 pcs`]);
  });

  it('records sales, cancellations and staff counts in the product stock history', async () => {
    const k = await bakery();
    const customer = await userWithToken(ctx);
    await fillCart(ctx, customer.token, k.branch.id, k.variant.id, 3);
    const order = await checkout(ctx, customer.token, { fulfilment: 'PICKUP' }).expect(201);
    await request(server).post(`${API}/orders/${order.body.id}/cancel`).auth(customer.token, { type: 'bearer' }).send({}).expect(200);
    await request(server).patch(`${API}/staff/products/${k.variant.id}`).auth(k.staff.token, { type: 'bearer' })
      .send({ stockQty: 25 }).expect(200);

    const history = await request(server).get(`${API}/staff/inventory/movements`).auth(k.staff.token, { type: 'bearer' }).expect(200);
    const product = history.body.filter((m: { itemType: string }) => m.itemType === 'PRODUCT');
    expect(product.map((m: { reason: string; delta: number; balanceAfter: number }) => [m.reason, m.delta, m.balanceAfter])).toEqual([
      ['ADJUST', 5, 25],
      ['CANCEL_RETURN', 3, 20],
      ['SALE', -3, 17],
    ]);
  });

  it('checks what staff record: no using more than exists, waste needs a reason, counts set the real amount', async () => {
    const k = await bakery();
    const move = (body: object) =>
      request(server).post(`${API}/staff/inventory/movements`).auth(k.staff.token, { type: 'bearer' }).send(body);

    const tooMuch = await move({ ingredientId: k.flour.id, kind: 'USED', qty: 5000 }).expect(400);
    expect(tooMuch.body.error.message).toContain('Only 1000');
    await move({ ingredientId: k.flour.id, kind: 'WASTED', qty: 100 }).expect(400);
    await move({ ingredientId: k.flour.id, kind: 'WASTED', qty: 100, note: 'Bag split' }).expect(201);
    const counted = await move({ ingredientId: k.flour.id, kind: 'COUNTED', qty: 750 }).expect(201);
    expect(counted.body.qty).toBe(750);

    const history = await request(server).get(`${API}/staff/inventory/movements`).auth(k.staff.token, { type: 'bearer' }).expect(200);
    expect(history.body.slice(0, 2).map((m: { reason: string; delta: number; note: string | null }) => [m.reason, m.delta, m.note])).toEqual([
      ['ADJUST', -150, null],
      ['WASTE', -100, 'Bag split'],
    ]);
  });

  it('keeps staff to their own branch and the setup to admins', async () => {
    const k = await bakery();
    const other = await createBranch(ctx, 'Other Kitchen');
    const otherStaff = await userWithToken(ctx, UserRole.BRANCH_STAFF, other.id);

    // Asking for another branch still returns their own (nothing received there)
    const res = await request(server).get(`${API}/staff/inventory?branchId=${k.branch.id}`)
      .auth(otherStaff.token, { type: 'bearer' }).expect(200);
    expect(res.body.find((r: { ingredientId: number }) => r.ingredientId === k.flour.id).qty).toBe(0);

    await request(server).post(`${API}/admin/inventory/ingredients`).auth(k.staff.token, { type: 'bearer' })
      .send({ name: 'Sneaky', unit: 'G' }).expect(403);
    await request(server).patch(`${API}/staff/products/${k.variant.id}`).auth(k.staff.token, { type: 'bearer' })
      .send({ lowThreshold: 1 }).expect(403);
  });

  it('emails the admins once when stock falls to its low level, then stays quiet for a day', async () => {
    const k = await bakery();
    await request(server).put(`${API}/admin/inventory/ingredients/${k.flour.id}/branches/${k.branch.id}`)
      .auth(admin.token, { type: 'bearer' }).send({ lowThreshold: 600 }).expect(200);
    await orderAndPrepare(k, 2); // flour 1000 → 500, below 600

    // The shared test database holds low rows from earlier runs: count them as already alerted
    const now = new Date();
    await ctx.prisma.branchProduct.updateMany({ where: { lastAlertAt: null }, data: { lastAlertAt: now } });
    await ctx.prisma.branchIngredientStock.updateMany({
      where: { lastAlertAt: null, NOT: { branchId: k.branch.id, ingredientId: k.flour.id } },
      data: { lastAlertAt: now },
    });

    const lowStock = ctx.app.get(LowStockService);
    const alerted = await lowStock.checkAndAlert();
    expect(alerted).toBeGreaterThan(0);

    const email = await ctx.prisma.notification.findFirstOrThrow({
      where: { to: admin.user.email, type: 'LOW_STOCK' },
      orderBy: { id: 'desc' },
    });
    expect(email.body).toContain(`${k.flour.name}: 500 g left (alert at 600)`);

    const row = await ctx.prisma.branchIngredientStock.findUniqueOrThrow({
      where: { branchId_ingredientId: { branchId: k.branch.id, ingredientId: k.flour.id } },
    });
    expect(row.lastAlertAt).not.toBeNull();

    // A second check soon after doesn't alert about this flour again
    await lowStock.checkAndAlert();
    const again = await ctx.prisma.notification.count({
      where: { to: admin.user.email, type: 'LOW_STOCK', body: { contains: `${k.flour.name}:` } },
    });
    expect(again).toBe(1);
  });
});
