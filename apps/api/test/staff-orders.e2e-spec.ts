import { randomUUID } from 'node:crypto';
import request from 'supertest';
import { API, createApp, createBranch, createProduct, run, userWithToken, type Ctx } from './helpers.js';
import { UserRole } from '../src/generated/prisma/enums.js';

describe('Phone, WhatsApp and walk-in orders (ST-05)', () => {
  let ctx: Ctx;
  let server: ReturnType<Ctx['app']['getHttpServer']>;

  beforeAll(async () => {
    ctx = await createApp();
    server = ctx.app.getHttpServer();
  });
  afterAll(() => ctx.app.close());

  async function shop() {
    const branch = await createBranch(ctx, 'Counter');
    const staff = await userWithToken(ctx, UserRole.BRANCH_STAFF, branch.id);
    const { variant } = await createProduct(ctx, { name: 'Bun', pricePaisa: 60000, stock: 10, branchIds: [branch.id] });
    // This branch charges its own price
    await ctx.prisma.branchProduct.update({
      where: { branchId_variantId: { branchId: branch.id, variantId: variant.id } },
      data: { priceOverridePaisa: 65000 },
    });
    return { branch, staff, variant, zone: branch.deliveryZones[0] };
  }

  const place = (token: string, body: object, key: string = randomUUID()) =>
    request(server).post(`${API}/staff/orders`).auth(token, { type: 'bearer' }).set('Idempotency-Key', key).send(body);

  it('takes a phone delivery order with the same prices, fees and stock rules as online', async () => {
    const s = await shop();
    const res = await place(s.staff.token, {
      source: 'PHONE',
      customerName: 'Ayesha Khan',
      customerPhone: '0300-1234567',
      customerEmail: `ayesha.${run}@example.com`,
      fulfilment: 'DELIVERY',
      address: { line1: 'House 4, Street 9', area: s.zone.name.toUpperCase() },
      items: [{ variantId: s.variant.id, quantity: 1 }, { variantId: s.variant.id, quantity: 1 }],
      notes: 'Ring twice',
    }).expect(201);

    expect(res.body).toMatchObject({
      source: 'PHONE',
      userId: null,
      branchId: s.branch.id,
      customerName: 'Ayesha Khan',
      customerPhone: '03001234567',
      subtotalPaisa: 130000, // 2 × branch price, same item merged
      deliveryFeePaisa: s.zone.feePaisa,
      totalPaisa: 130000 + s.zone.feePaisa,
      status: 'PLACED',
    });
    expect(res.body.items).toHaveLength(1);
    expect(res.body.addressSnapshot).toMatchObject({ line1: 'House 4, Street 9', area: s.zone.name });

    const row = await ctx.prisma.branchProduct.findUniqueOrThrow({
      where: { branchId_variantId: { branchId: s.branch.id, variantId: s.variant.id } },
    });
    expect(row.stockQty).toBe(8);

    // On the board, and the customer gets the confirmation email
    const board = await request(server).get(`${API}/staff/orders`).auth(s.staff.token, { type: 'bearer' }).expect(200);
    expect(board.body.map((o: { id: number }) => o.id)).toContain(res.body.id);
    const email = await ctx.prisma.notification.findFirst({ where: { to: `ayesha.${run}@example.com`, type: 'ORDER_PLACED' } });
    expect(email?.body).toContain(res.body.orderNo);
  });

  it('lets walk-in orders skip the phone number, but not phone orders', async () => {
    const s = await shop();
    await place(s.staff.token, {
      source: 'WALK_IN', customerName: 'Counter customer', fulfilment: 'PICKUP', items: [{ variantId: s.variant.id, quantity: 1 }],
    }).expect(201);
    const noPhone = await place(s.staff.token, {
      source: 'PHONE', customerName: 'Caller', fulfilment: 'PICKUP', items: [{ variantId: s.variant.id, quantity: 1 }],
    }).expect(400);
    expect(JSON.stringify(noPhone.body)).toContain('Pakistani mobile');
  });

  it('returns the same order when the same request is sent twice', async () => {
    const s = await shop();
    const body = { source: 'WHATSAPP', customerName: 'Bilal', customerPhone: '03211234567', fulfilment: 'PICKUP', items: [{ variantId: s.variant.id, quantity: 2 }] };
    const key = randomUUID();
    const first = await place(s.staff.token, body, key).expect(201);
    const again = await place(s.staff.token, body, key).expect(200);
    expect(again.body.id).toBe(first.body.id);
    const row = await ctx.prisma.branchProduct.findUniqueOrThrow({
      where: { branchId_variantId: { branchId: s.branch.id, variantId: s.variant.id } },
    });
    expect(row.stockQty).toBe(8);
  });

  it('applies delivery areas and stock, and keeps staff to their own branch', async () => {
    const s = await shop();
    const other = await shop();
    const outside = await place(s.staff.token, {
      source: 'PHONE', customerName: 'Far away', customerPhone: '03001234567', fulfilment: 'DELIVERY',
      address: { line1: 'Somewhere 1', area: 'Not An Area' }, items: [{ variantId: s.variant.id, quantity: 2 }],
    }).expect(422);
    expect(outside.body.error.code).toBe('OUTSIDE_DELIVERY_AREA');

    const tooMany = await place(s.staff.token, {
      source: 'PHONE', customerName: 'Big order', customerPhone: '03001234567', fulfilment: 'PICKUP', items: [{ variantId: s.variant.id, quantity: 11 }],
    }).expect(409);
    expect(tooMany.body.error.code).toBe('SOLD_OUT');

    // Asking for another branch still places it at their own; the other branch's item isn't sold there
    const wrong = await request(server).post(`${API}/staff/orders?branchId=${other.branch.id}`).auth(s.staff.token, { type: 'bearer' })
      .set('Idempotency-Key', randomUUID())
      .send({ source: 'PHONE', customerName: 'Mix up', customerPhone: '03001234567', fulfilment: 'PICKUP', items: [{ variantId: other.variant.id, quantity: 1 }] })
      .expect(409);
    expect(wrong.body.error.code).toBe('ITEM_UNAVAILABLE');

    const customer = await userWithToken(ctx);
    await place(customer.token, {
      source: 'PHONE', customerName: 'Me', customerPhone: '03001234567', fulfilment: 'PICKUP', items: [{ variantId: s.variant.id, quantity: 1 }],
    }).expect(403);
  });
});
