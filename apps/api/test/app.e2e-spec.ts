import request from 'supertest';
import { API, createApp, createBranch, createProduct, run, userWithToken, type Ctx } from './helpers.js';
import { UserRole } from '../src/generated/prisma/enums.js';

describe('Platform, auth and catalogue (e2e)', () => {
  let ctx: Ctx;
  let server: ReturnType<Ctx['app']['getHttpServer']>;

  beforeAll(async () => {
    ctx = await createApp();
    server = ctx.app.getHttpServer();
  });
  afterAll(() => ctx.app.close());

  describe('platform', () => {
    it('serves health under /api/v1 with security headers and a request id', async () => {
      const res = await request(server).get(`${API}/health/ready`).expect(200);
      expect(res.body).toEqual({ status: 'ok', db: 'up' });
      expect(res.headers['x-content-type-options']).toBe('nosniff');
      expect(res.headers['x-request-id']).toBeTruthy();
    });

    it('returns the single error shape (SRS §13.1)', async () => {
      const res = await request(server).get(`${API}/products/does-not-exist-${run}`).expect(404);
      expect(res.body.error).toMatchObject({ code: 'NOT_FOUND', message: 'Product not found' });
      expect(res.body.error.requestId).toBeTruthy();
    });

    it('removed the old debug endpoints', async () => {
      await request(server).get(`${API}/auth/admin-only`).expect(404);
      await request(server).get(`${API}/auth/branch-access`).expect(404);
    });
  });

  describe('auth (CU-04)', () => {
    const email = `New.Customer.${run}@E2E.test`;

    it('requires a valid Pakistani phone number', async () => {
      const res = await request(server)
        .post(`${API}/auth/register`)
        .send({ name: 'Ali', email, password: 'password123' })
        .expect(400);
      expect(res.body.error.code).toBe('VALIDATION_FAILED');
      expect(JSON.stringify(res.body.error.details)).toContain('phone');
    });

    it('rejects passwords longer than bcrypt can use', async () => {
      await request(server)
        .post(`${API}/auth/register`)
        .send({ name: 'Ali', email, password: 'x'.repeat(73), phone: '03001234567' })
        .expect(400);
    });

    it('registers with a lower-cased email and never returns the password', async () => {
      const res = await request(server)
        .post(`${API}/auth/register`)
        .send({ name: '  Ali Raza ', email, password: 'password123', phone: '0300-123 4567' })
        .expect(201);
      expect(res.body.user.email).toBe(email.toLowerCase());
      expect(res.body.user.name).toBe('Ali Raza');
      expect(res.body.user.phone).toBe('03001234567');
      expect(res.body.user).not.toHaveProperty('password');
    });

    it('treats the email as case-insensitive for duplicates and login', async () => {
      await request(server)
        .post(`${API}/auth/signup`)
        .send({ name: 'Ali', email: email.toUpperCase(), password: 'password123', phone: '03001234567' })
        .expect(409);

      const login = await request(server)
        .post(`${API}/auth/login`)
        .send({ email: email.toUpperCase(), password: 'password123' })
        .expect(200);
      expect(login.body.accessToken).toBeTruthy();

      const profile = await request(server)
        .get(`${API}/auth/profile`)
        .auth(login.body.accessToken, { type: 'bearer' })
        .expect(200);
      expect(profile.body.email).toBe(email.toLowerCase());
    });

    it('blocks a deactivated account immediately, even with a valid token', async () => {
      const { user, token } = await userWithToken(ctx);
      await ctx.prisma.user.update({ where: { id: user.id }, data: { isActive: false } });

      await request(server).get(`${API}/auth/profile`).auth(token, { type: 'bearer' }).expect(401);
      const res = await request(server)
        .post(`${API}/auth/login`)
        .send({ email: user.email, password: 'e2e-password-123' })
        .expect(401);
      expect(res.body.error.message).toBe('This account has been deactivated');
    });

    it('records logins in the audit log', async () => {
      const { user } = await userWithToken(ctx);
      const entry = await ctx.prisma.auditLog.findFirst({
        where: { action: 'LOGIN', actorId: user.id },
      });
      expect(entry).not.toBeNull();
    });
  });

  describe('catalogue (CU-01..03, AD-01, BR-06)', () => {
    it('lets an admin create a product with sizes, listed at every branch', async () => {
      const branch = await createBranch(ctx, 'Catalogue');
      const { token } = await userWithToken(ctx, UserRole.ADMIN);
      const category = await request(server)
        .post(`${API}/categories`)
        .auth(token, { type: 'bearer' })
        .send({ name: `Tea Cakes ${run}`, sortOrder: 5 })
        .expect(201);

      const created = await request(server)
        .post(`${API}/products`)
        .auth(token, { type: 'bearer' })
        .send({
          name: `Pineapple Cake ${run}`,
          categoryId: category.body.id,
          variants: [
            { label: '1 lb', pricePaisa: 120000 },
            { label: '2 lb', pricePaisa: 220000 },
          ],
        })
        .expect(201);
      expect(created.body.slug).toBe(`pineapple-cake-${run}`);

      const listed = await ctx.prisma.branchProduct.count({
        where: { branchId: branch.id, variant: { productId: created.body.id } },
      });
      expect(listed).toBe(2);
    });

    it('rejects duplicate category names regardless of case', async () => {
      const { token } = await userWithToken(ctx, UserRole.ADMIN);
      await request(server).post(`${API}/categories`).auth(token, { type: 'bearer' })
        .send({ name: `Rusks ${run}` }).expect(201);
      await request(server).post(`${API}/categories`).auth(token, { type: 'bearer' })
        .send({ name: `RUSKS ${run}` }).expect(409);
    });

    it('filters by category and finds products despite typos (CU-02)', async () => {
      const branch = await createBranch(ctx, 'Search');
      const { category } = await createProduct(ctx, {
        name: 'Chocolate Truffle Cake',
        pricePaisa: 200000,
        stock: 3,
        branchIds: [branch.id],
      });

      const byCategory = await request(server).get(`${API}/products?category=${category.slug}`).expect(200);
      expect(byCategory.body.some((p: { name: string }) => p.name.startsWith('Chocolate Truffle'))).toBe(true);

      const typo = await request(server).get(`${API}/products?q=choclate%20trufle`).expect(200);
      expect(typo.body[0].name).toContain('Chocolate Truffle');
    });

    it('shows price and availability for the chosen branch without exposing stock', async () => {
      const open = await createBranch(ctx, 'Has Stock');
      const empty = await createBranch(ctx, 'No Stock');
      const { product } = await createProduct(ctx, {
        name: 'Lemon Tart',
        pricePaisa: 30000,
        stock: 5,
        branchIds: [open.id],
      });
      await ctx.prisma.branchProduct.create({
        data: { branchId: empty.id, variantId: product.variants[0].id, stockQty: 0 },
      });

      const atOpen = await request(server).get(`${API}/products/${product.slug}?branchId=${open.id}`).expect(200);
      expect(atOpen.body.available).toBe(true);
      expect(atOpen.body.variants[0]).toEqual({
        id: product.variants[0].id,
        label: 'Regular',
        pricePaisa: 30000,
        available: true,
      });

      const atEmpty = await request(server).get(`${API}/products/${product.id}?branchId=${empty.id}`).expect(200);
      expect(atEmpty.body.available).toBe(false);
    });

    it('deactivates (not deletes) a product that is in a cart, and hides it (BR-06)', async () => {
      const branch = await createBranch(ctx, 'Deactivate');
      const { product, variant } = await createProduct(ctx, {
        name: 'Seasonal Pie',
        pricePaisa: 50000,
        stock: 5,
        branchIds: [branch.id],
      });
      const customer = await userWithToken(ctx);
      await request(server).post(`${API}/cart/items`).auth(customer.token, { type: 'bearer' })
        .send({ variantId: variant.id, quantity: 1 }).expect(201);

      const { token } = await userWithToken(ctx, UserRole.ADMIN);
      // Previously a hard delete that crashed with 500 (foreign key)
      await request(server).delete(`${API}/products/${product.id}`).auth(token, { type: 'bearer' }).expect(200);

      expect(await ctx.prisma.product.findUnique({ where: { id: product.id } })).toMatchObject({ isActive: false });
      await request(server).get(`${API}/products/${product.id}`).expect(404);

      const cart = await request(server).get(`${API}/cart`).auth(customer.token, { type: 'bearer' }).expect(200);
      expect(cart.body.items[0]).toMatchObject({ available: false, unavailableReason: 'No longer on the menu', categoryName: `E2E ${run}` });
      expect(cart.body.subtotalPaisa).toBe(0);
    });

    it('deactivates a category that still has products instead of failing', async () => {
      const branch = await createBranch(ctx, 'Category Off');
      const { product } = await createProduct(ctx, { name: 'Bun', pricePaisa: 5000, stock: 1, branchIds: [branch.id] });
      // Its own category, so other tests' products stay visible
      const category = await ctx.prisma.category.create({
        data: { name: `Going Away ${run}`, slug: `going-away-${run}` },
      });
      await ctx.prisma.product.update({ where: { id: product.id }, data: { categoryId: category.id } });
      const { token } = await userWithToken(ctx, UserRole.ADMIN);
      await request(server).delete(`${API}/categories/${category.id}`).auth(token, { type: 'bearer' }).expect(200);
      await request(server).get(`${API}/categories/${category.id}`).expect(404);
    });

    it('limits menu management to admins', async () => {
      const { token } = await userWithToken(ctx, UserRole.CUSTOMER);
      await request(server).post(`${API}/categories`).auth(token, { type: 'bearer' }).send({ name: 'Hack' }).expect(403);
      await request(server).post(`${API}/categories`).send({ name: 'Hack' }).expect(401);
    });
  });

  describe('cart (CU-06)', () => {
    it('caps each item at 20 units', async () => {
      const branch = await createBranch(ctx, 'Cart Cap');
      const { variant } = await createProduct(ctx, { name: 'Cupcake', pricePaisa: 8000, stock: 100, branchIds: [branch.id] });
      const { token } = await userWithToken(ctx);

      await request(server).post(`${API}/cart/items`).auth(token, { type: 'bearer' })
        .send({ variantId: variant.id, quantity: 15 }).expect(201);
      const res = await request(server).post(`${API}/cart/items`).auth(token, { type: 'bearer' })
        .send({ variantId: variant.id, quantity: 10 }).expect(400);
      expect(res.body.error.message).toContain('Maximum 20');
    });

    it('clears an empty cart without an error', async () => {
      const { token } = await userWithToken(ctx);
      const res = await request(server).delete(`${API}/cart`).auth(token, { type: 'bearer' }).expect(200);
      expect(res.body.items).toEqual([]);
    });
  });
});
