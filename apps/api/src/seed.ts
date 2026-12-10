/**
 * Development / staging seed (SRS §21, week 1: "seed data for 3 branches").
 *
 *   pnpm --filter api build && SEED_PASSWORD=... pnpm --filter api db:seed
 *
 * Idempotent: it only creates what is missing and never overwrites data.
 * Menu items, delivery areas and fees below are SAMPLE values for local
 * testing — replace them with the client's real menu, zones and prices.
 */
import 'dotenv/config';
import * as bcrypt from 'bcryptjs';
import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from './generated/prisma/client.js';
import { UserRole } from './generated/prisma/enums.js';
import { slugify } from './common/slug.js';

const prisma = new PrismaClient({
  adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL! }),
});

/** The three branches named in SRS §1.1, with sample delivery areas. */
const BRANCHES = [
  { name: 'Johar Town', address: 'Johar Town, Lahore', zones: ['Johar Town', 'Wapda Town', 'Valencia'] },
  { name: 'DHA', address: 'DHA, Lahore', zones: ['DHA Phase 5', 'DHA Phase 6', 'Cantt'] },
  { name: 'Model Town', address: 'Model Town, Lahore', zones: ['Model Town', 'Faisal Town', 'Garden Town'] },
];

/** CU-01 menu categories, in menu order. */
const CATEGORIES = ['Cakes', 'Pastries', 'Bread', 'Custom Cakes'];

/** Unsplash photos (free licence) for the sample menu. */
const photo = (id: string) =>
  `https://images.unsplash.com/photo-${id}?auto=format&fit=crop&w=1200&q=80`;

/** Sample menu (prices in paisa). */
const PRODUCTS = [
  {
    name: 'Chocolate Fudge Cake',
    category: 'Cakes',
    description: 'Rich chocolate sponge layered with fudge frosting.',
    variants: [{ label: '1 lb', pricePaisa: 150000 }, { label: '2 lb', pricePaisa: 280000 }],
    stock: 6,
    image: photo('1578985545062-69928b1d9587'),
  },
  {
    name: 'Red Velvet Cake',
    category: 'Cakes',
    description: 'Soft red velvet sponge with cream cheese frosting.',
    variants: [{ label: '1 lb', pricePaisa: 160000 }, { label: '2 lb', pricePaisa: 300000 }],
    stock: 4,
    image: photo('1571115177098-24ec42ed204d'),
  },
  {
    name: 'Chicken Patty',
    category: 'Pastries',
    description: 'Flaky puff pastry filled with spiced chicken.',
    variants: [{ label: 'Single', pricePaisa: 12000 }],
    stock: 40,
    image: photo('1483695028939-5bb13f8648b0'),
  },
  {
    name: 'Chocolate Brownie',
    category: 'Pastries',
    description: 'Dense, fudgy brownie with a crackly top.',
    variants: [{ label: 'Single', pricePaisa: 18000 }, { label: 'Box of 6', pricePaisa: 100000 }],
    stock: 30,
    image: photo('1606313564200-e75d5e30476c'),
  },
  {
    name: 'Milky Bread',
    category: 'Bread',
    description: 'Soft white sandwich loaf, baked every morning.',
    variants: [{ label: 'Large loaf', pricePaisa: 22000 }],
    stock: 25,
    image: photo('1549931319-a545dcf3bc73'),
  },
  {
    name: 'Celebration Cake (Custom)',
    category: 'Custom Cakes',
    description: 'Your choice of flavour and message. Needs 24 hours notice.',
    variants: [{ label: '2 lb', pricePaisa: 450000 }, { label: '4 lb', pricePaisa: 850000 }],
    madeToOrder: true,
    image: photo('1621303837174-89787a7d4729'),
  },
];

async function ensureBranches() {
  for (const b of BRANCHES) {
    let branch = await prisma.branch.findFirst({ where: { name: b.name } });
    branch ??= await prisma.branch.create({ data: { name: b.name, address: b.address } });

    for (const zone of b.zones) {
      await prisma.deliveryZone.upsert({
        where: { branchId_name: { branchId: branch.id, name: zone } },
        update: {},
        create: { branchId: branch.id, name: zone, feePaisa: 15000, minOrderPaisa: 100000, estMinutes: 45 },
      });
    }
  }
}

async function ensureCategories() {
  for (const [index, name] of CATEGORIES.entries()) {
    const existing = await prisma.category.findFirst({
      where: { name: { equals: name, mode: 'insensitive' } },
    });
    if (existing) continue;
    let slug = slugify(name);
    if (await prisma.category.findUnique({ where: { slug } })) slug = `${slug}-${index + 1}`;
    await prisma.category.create({ data: { name, slug, sortOrder: (index + 1) * 10 } });
  }
}

async function ensureProducts() {
  const branches = await prisma.branch.findMany({ select: { id: true } });

  for (const p of PRODUCTS) {
    const exists = await prisma.product.findFirst({
      where: { name: { equals: p.name, mode: 'insensitive' } },
    });
    if (exists) {
      // Fill in a photo for an earlier sample item that has none; never replace one.
      if (!exists.imageUrl) {
        await prisma.product.update({ where: { id: exists.id }, data: { imageUrl: p.image } });
      }
      continue;
    }

    const category = await prisma.category.findFirstOrThrow({ where: { name: p.category } });
    let slug = slugify(p.name);
    if (await prisma.product.findUnique({ where: { slug } })) slug = `${slug}-sample`;

    const product = await prisma.product.create({
      data: {
        name: p.name,
        slug,
        description: p.description,
        imageUrl: p.image,
        categoryId: category.id,
        isMadeToOrder: p.madeToOrder ?? false,
        leadTimeMinutes: p.madeToOrder ? 24 * 60 : 60,
        variants: { create: p.variants.map((v, i) => ({ ...v, sortOrder: i })) },
      },
      include: { variants: true },
    });

    await prisma.branchProduct.createMany({
      data: branches.flatMap((b) =>
        product.variants.map((v) => ({
          branchId: b.id,
          variantId: v.id,
          stockQty: p.stock ?? 0,
        })),
      ),
      skipDuplicates: true,
    });
  }

  // Any size not yet listed at a branch (e.g. a branch added later)
  const variants = await prisma.productVariant.findMany({ select: { id: true } });
  await prisma.branchProduct.createMany({
    data: branches.flatMap((b) => variants.map((v) => ({ branchId: b.id, variantId: v.id }))),
    skipDuplicates: true,
  });
}

async function ensureAccounts() {
  const password = process.env.SEED_PASSWORD;
  if (!password || password.length < 8) {
    console.log('SEED_PASSWORD not set (min 8 chars): skipping admin/staff accounts.');
    return;
  }
  const hash = await bcrypt.hash(password, 12);

  const accounts = [
    { name: 'Owner (Admin)', email: 'admin@sheikhsbakers.local', role: UserRole.ADMIN, branch: null },
    ...BRANCHES.map((b) => ({
      name: `${b.name} Staff`,
      email: `staff.${slugify(b.name)}@sheikhsbakers.local`,
      role: UserRole.BRANCH_STAFF,
      branch: b.name,
    })),
  ];

  for (const a of accounts) {
    if (await prisma.user.findUnique({ where: { email: a.email } })) continue;
    const branch = a.branch
      ? await prisma.branch.findFirstOrThrow({ where: { name: a.branch } })
      : null;
    await prisma.user.create({
      data: { name: a.name, email: a.email, password: hash, role: a.role, branchId: branch?.id ?? null },
    });
    console.log(`Created ${a.role} ${a.email}`);
  }
}

async function main() {
  await ensureBranches();
  await ensureCategories();
  await ensureProducts();
  await ensureAccounts();
  console.log('Seed complete.');
}

try {
  await main();
} finally {
  await prisma.$disconnect();
}
