import request from 'supertest';
import { API, checkout, createApp, createBranch, createProduct, fillCart, userWithToken, type Ctx } from './helpers.js';
import { UserRole } from '../src/generated/prisma/enums.js';
import { karachiToday } from '../src/orders/order-rules.js';

describe('Report export (AD-06)', () => {
  let ctx: Ctx;
  let server: ReturnType<Ctx['app']['getHttpServer']>;
  let admin: Awaited<ReturnType<typeof userWithToken>>;
  const today = karachiToday();

  beforeAll(async () => {
    ctx = await createApp();
    server = ctx.app.getHttpServer();
    admin = await userWithToken(ctx, UserRole.ADMIN);
  });
  afterAll(() => ctx.app.close());

  const exportCsv = (query: string) =>
    request(server).get(`${API}/admin/reports/export?${query}`).auth(admin.token, { type: 'bearer' });

  /** One branch with a completed order and a cancelled one, and a second branch with one order. */
  async function scenario() {
    const branch = await createBranch(ctx, 'Export');
    const other = await createBranch(ctx, 'Export Other');
    const { variant, product } = await createProduct(ctx, {
      name: 'Plum Cake',
      pricePaisa: 50000,
      stock: 20,
      branchIds: [branch.id, other.id],
    });

    const a = await userWithToken(ctx);
    await fillCart(ctx, a.token, branch.id, variant.id, 3);
    const kept = await checkout(ctx, a.token, { fulfilment: 'PICKUP' }).expect(201);

    const b = await userWithToken(ctx);
    await fillCart(ctx, b.token, branch.id, variant.id, 1);
    const gone = await checkout(ctx, b.token, { fulfilment: 'PICKUP' }).expect(201);
    // A reason that a spreadsheet would try to run as a formula
    await request(server).post(`${API}/orders/${gone.body.id}/cancel`).auth(b.token, { type: 'bearer' })
      .send({ reason: '=HYPERLINK("http://evil.example")' }).expect(200);

    const c = await userWithToken(ctx);
    await fillCart(ctx, c.token, other.id, variant.id, 2);
    await checkout(ctx, c.token, { fulfilment: 'PICKUP' }).expect(201);

    return { branch, other, product, kept: kept.body, gone: gone.body };
  }

  it('exports every order of a branch as a downloadable CSV', async () => {
    const { branch, kept, gone } = await scenario();
    const res = await exportCsv(`type=orders&from=${today}&to=${today}&branchId=${branch.id}`).expect(200);

    expect(res.headers['content-type']).toContain('text/csv');
    expect(res.headers['content-disposition']).toMatch(/attachment; filename="?sheikhs-bakers-orders-export-.+\.csv"?/);

    const lines = res.text.replace(/^﻿/, '').trim().split('\r\n');
    expect(lines[0]).toBe(
      'Order,Placed (Karachi),Branch,Source,Fulfilment,Status,Customer,Phone,Items,Subtotal (Rs),Delivery (Rs),Total (Rs),Payment,Scheduled for (Karachi),Cancel reason',
    );
    expect(lines).toHaveLength(3); // header + the two orders of this branch only
    expect(res.text).toContain(`${kept.orderNo},`);
    expect(res.text).toContain(',3,1500.00,0.00,1500.00,');
    // The cancel reason is kept, but neutralised so it can't run as a formula
    const cancelled = lines.find((l) => l.startsWith(gone.orderNo))!;
    expect(cancelled).toContain(`"'=HYPERLINK(""http://evil.example"")"`);
  });

  it('exports daily sales per branch, leaving cancelled orders out of sales', async () => {
    const { branch } = await scenario();
    const res = await exportCsv(`type=sales&from=${today}&to=${today}&branchId=${branch.id}`).expect(200);
    const lines = res.text.replace(/^﻿/, '').trim().split('\r\n');
    expect(lines).toEqual(['Date,Branch,Orders,Sales (Rs),Cancelled orders', `${today},${branch.name},1,1500.00,1`]);
  });

  it('exports units sold per product size', async () => {
    const { branch, product } = await scenario();
    const res = await exportCsv(`type=items&from=${today}&to=${today}&branchId=${branch.id}`).expect(200);
    expect(res.text).toContain(`${product.name},Regular,3,1500.00`);
  });

  it('gives the same figures as data for the printable report', async () => {
    const { branch, product } = await scenario();
    const res = await request(server).get(`${API}/admin/reports/range?from=${today}&to=${today}&branchId=${branch.id}`)
      .auth(admin.token, { type: 'bearer' }).expect(200);
    expect(res.body).toMatchObject({
      branch: branch.name,
      totals: { orders: 1, cancelled: 1, salesPaisa: 150000 },
      days: [{ day: today, branch: branch.name, orders: 1, cancelled: 1, salesPaisa: 150000 }],
      items: [{ product: product.name, size: 'Regular', qty: 3, salesPaisa: 150000 }],
    });
  });

  it('rejects reversed and over-long date ranges', async () => {
    await exportCsv(`type=orders&from=2026-12-10&to=2026-12-01`).expect(400);
    await exportCsv(`type=orders&from=2025-01-01&to=2026-12-31`).expect(400);
    await exportCsv(`type=everything&from=${today}&to=${today}`).expect(400);
  });

  it('is for admins only', async () => {
    const branch = await createBranch(ctx, 'Export Staff');
    const manager = await userWithToken(ctx, UserRole.BRANCH_MANAGER, branch.id);
    await request(server).get(`${API}/admin/reports/export?type=orders&from=${today}&to=${today}`)
      .auth(manager.token, { type: 'bearer' }).expect(403);
  });
});
