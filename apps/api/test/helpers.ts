import { Test } from '@nestjs/testing';
import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import * as bcrypt from 'bcryptjs';
import { randomUUID } from 'node:crypto';
import { AppModule } from '../src/app.module.js';
import { configureApp } from '../src/setup.js';
import { PrismaService } from '../src/prisma/prisma.service.js';
import { UserRole } from '../src/generated/prisma/enums.js';

export const API = '/api/v1';
export const PASSWORD = 'e2e-password-123';
const HASH = bcrypt.hashSync(PASSWORD, 4);

/** Unique suffix so every run creates its own data in the shared test DB. */
export const run = Date.now().toString(36);

export async function createApp() {
  const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
  const app = moduleRef.createNestApplication();
  configureApp(app);
  await app.init();
  return { app, prisma: app.get(PrismaService) };
}

export type Ctx = { app: INestApplication; prisma: PrismaService };

let counter = 0;

/** Creates a user directly and logs in through the API. */
export async function userWithToken(
  ctx: Ctx,
  role: UserRole = UserRole.CUSTOMER,
  branchId: number | null = null,
) {
  counter++;
  const email = `${role.toLowerCase()}.${run}.${counter}@e2e.test`;
  const user = await ctx.prisma.user.create({
    data: {
      name: `${role} ${counter}`,
      email,
      password: HASH,
      phone: '03001234567',
      role,
      branchId,
    },
  });
  const res = await request(ctx.app.getHttpServer())
    .post(`${API}/auth/login`)
    .send({ email, password: PASSWORD })
    .expect(200);
  return { user, token: res.body.accessToken as string };
}

/** A branch with one delivery zone (fee Rs. 150, minimum Rs. 1,000). */
export async function createBranch(ctx: Ctx, name: string) {
  return ctx.prisma.branch.create({
    data: {
      name: `${name} ${run}`,
      address: `${name}, Lahore`,
      deliveryZones: {
        create: { name: `${name} Area ${run}`, feePaisa: 15000, minOrderPaisa: 100000 },
      },
    },
    include: { deliveryZones: true },
  });
}

/** A product with one size, listed at the given branches with this stock. */
export async function createProduct(
  ctx: Ctx,
  opts: {
    name: string;
    pricePaisa: number;
    stock: number;
    branchIds: number[];
    madeToOrder?: boolean;
  },
) {
  const category = await ctx.prisma.category.upsert({
    where: { slug: `e2e-${run}` },
    update: {},
    create: { name: `E2E ${run}`, slug: `e2e-${run}` },
  });
  const product = await ctx.prisma.product.create({
    data: {
      name: `${opts.name} ${run}`,
      slug: `${opts.name.toLowerCase().replace(/\W+/g, '-')}-${run}-${++counter}`,
      categoryId: category.id,
      isMadeToOrder: opts.madeToOrder ?? false,
      leadTimeMinutes: opts.madeToOrder ? 24 * 60 : 60,
      variants: { create: { label: 'Regular', pricePaisa: opts.pricePaisa } },
    },
    include: { variants: true },
  });
  const variant = product.variants[0];
  await ctx.prisma.branchProduct.createMany({
    data: opts.branchIds.map((branchId) => ({ branchId, variantId: variant.id, stockQty: opts.stock })),
  });
  return { product, variant, category };
}

/** Puts `qty` of a variant into the customer's cart at a branch. */
export async function fillCart(ctx: Ctx, token: string, branchId: number, variantId: number, qty = 1) {
  const server = ctx.app.getHttpServer();
  await request(server).put(`${API}/cart/branch`).auth(token, { type: 'bearer' }).send({ branchId }).expect(200);
  await request(server)
    .post(`${API}/cart/items`)
    .auth(token, { type: 'bearer' })
    .send({ variantId, quantity: qty })
    .expect(201);
}

export function checkout(ctx: Ctx, token: string, body: object, key: string | null = randomUUID()) {
  const req = request(ctx.app.getHttpServer())
    .post(`${API}/orders`)
    .auth(token, { type: 'bearer' })
    .send(body);
  return key ? req.set('Idempotency-Key', key) : req;
}
