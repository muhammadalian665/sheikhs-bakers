import request from 'supertest';
import { API, createApp, createBranch, createProduct, run, userWithToken, type Ctx } from './helpers.js';
import { UserRole } from '../src/generated/prisma/enums.js';

describe('Menu editing: details, sizes and branch prices (AD-01, BR-07)', () => {
  let ctx: Ctx;
  let server: ReturnType<Ctx['app']['getHttpServer']>;
  let admin: Awaited<ReturnType<typeof userWithToken>>;

  beforeAll(async () => {
    ctx = await createApp();
    server = ctx.app.getHttpServer();
    admin = await userWithToken(ctx, UserRole.ADMIN);
  });
  afterAll(() => ctx.app.close());

  it('edits details, adds and hides sizes, and sets a price for one branch only', async () => {
    const north = await createBranch(ctx, 'North');
    const south = await createBranch(ctx, 'South');
    const { product, variant } = await createProduct(ctx, {
      name: `Fruit Cake ${run}`,
      pricePaisa: 150000,
      stock: 5,
      branchIds: [north.id, south.id],
    });
    const as = (r: request.Test) => r.auth(admin.token, { type: 'bearer' });

    // Details
    await as(request(server).patch(`${API}/products/${product.id}`))
      .send({ name: `Fresh Fruit Cake ${run}`, description: 'Layered with cream' }).expect(200);

    // A new size is listed at every branch
    const added = await as(request(server).post(`${API}/products/${product.id}/variants`))
      .send({ label: '2 lb', pricePaisa: 280000 }).expect(201);

    // North charges more for the 1 lb size
    await as(request(server).patch(`${API}/staff/products/${variant.id}?branchId=${north.id}`))
      .send({ priceOverridePaisa: 165000 }).expect(200);

    const detail = await as(request(server).get(`${API}/admin/products/${product.id}`)).expect(200);
    expect(detail.body.name).toBe(`Fresh Fruit Cake ${run}`);
    const oneLb = detail.body.variants.find((v: { id: number }) => v.id === variant.id);
    expect(oneLb.branchProducts).toEqual(expect.arrayContaining([
      expect.objectContaining({ branchId: north.id, priceOverridePaisa: 165000 }),
      expect.objectContaining({ branchId: south.id, priceOverridePaisa: null }),
    ]));
    const twoLb = detail.body.variants.find((v: { id: number }) => v.id === added.body.id);
    expect(twoLb.branchProducts.map((b: { branchId: number }) => b.branchId)).toEqual(
      expect.arrayContaining([north.id, south.id]),
    );

    // Customers see the branch price
    const atNorth = await request(server).get(`${API}/products/${product.id}?branchId=${north.id}`).expect(200);
    const atSouth = await request(server).get(`${API}/products/${product.id}?branchId=${south.id}`).expect(200);
    const price = (body: { variants: { id: number; pricePaisa: number }[] }) =>
      body.variants.find((v) => v.id === variant.id)?.pricePaisa;
    expect(price(atNorth.body)).toBe(165000);
    expect(price(atSouth.body)).toBe(150000);

    // Clearing the override goes back to the base price; hiding a size removes it from the menu
    await as(request(server).patch(`${API}/staff/products/${variant.id}?branchId=${north.id}`))
      .send({ priceOverridePaisa: null }).expect(200);
    await as(request(server).patch(`${API}/products/${product.id}/variants/${added.body.id}`))
      .send({ isActive: false }).expect(200);
    const after = await request(server).get(`${API}/products/${product.id}?branchId=${north.id}`).expect(200);
    expect(price(after.body)).toBe(150000);
    expect(after.body.variants.map((v: { id: number }) => v.id)).not.toContain(added.body.id);
  });

  it('keeps menu editing to admins', async () => {
    const branch = await createBranch(ctx, 'Locked');
    const manager = await userWithToken(ctx, UserRole.BRANCH_MANAGER, branch.id);
    const { product } = await createProduct(ctx, { name: `Locked ${run}`, pricePaisa: 50000, stock: 1, branchIds: [branch.id] });
    await request(server).get(`${API}/admin/products/${product.id}`).auth(manager.token, { type: 'bearer' }).expect(403);
    await request(server).post(`${API}/products/${product.id}/variants`).auth(manager.token, { type: 'bearer' })
      .send({ label: 'Big', pricePaisa: 90000 }).expect(403);
  });
});
