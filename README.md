# Sheikh's Bakers

Online ordering for Sheikh's Bakers' three Lahore branches (Johar Town, DHA,
Model Town). Customers order online for delivery or pickup with cash on
delivery; each branch's staff see only their own orders; the owner sees sales
across all branches.

- `apps/api` — NestJS 12 + Prisma 7 + PostgreSQL, served under `/api/v1`
- `apps/web` — Next.js 16 storefront, staff panel (`/staff`) and admin panel (`/admin`)
- `infra/` — Docker Compose for PostgreSQL
- `docs/adr/` — implementation decisions that refine the client SRS

## Run locally

Requires Node 24, pnpm and Docker.

```bash
pnpm install

# 1. Database
cp .env.example .env                # set POSTGRES_PASSWORD
docker compose --env-file .env -f infra/docker-compose.yml up -d   # PostgreSQL + Mailpit

# 2. API (http://localhost:4000/api/v1)
cp apps/api/.env.example apps/api/.env   # set DATABASE_URL and a 32+ char JWT_SECRET
cd apps/api
pnpm exec prisma migrate deploy
pnpm build
SEED_PASSWORD='choose-a-password' pnpm db:seed   # branches, zones, sample menu, admin + staff accounts
pnpm start:dev

# 3. Web (http://localhost:3000)
cd ../web
cp .env.example .env.local
pnpm dev
```

Seeded accounts (password = `SEED_PASSWORD`):

| Role | Email |
|---|---|
| Admin (owner) | `admin@sheikhsbakers.local` |
| Johar Town staff | `staff.johar-town@sheikhsbakers.local` |
| DHA staff | `staff.dha@sheikhsbakers.local` |
| Model Town staff | `staff.model-town@sheikhsbakers.local` |

Emails (order confirmation, delivered/collected, cancelled) are sent by a
background worker from an outbox table. Locally they all land in **Mailpit**
at http://localhost:8025, and nothing reaches real inboxes. Without
`SMTP_HOST` in `apps/api/.env` they are written to the API log instead.

Customers sign up on the website. The seeded menu items, delivery areas and
fees are **sample data**: replace them with the client's real menu via
`/admin/menu` and `/admin/branches`.

## Tests

```bash
cd apps/api
pnpm test        # unit tests
pnpm test:e2e    # API end-to-end tests on the sheikhs_bakers_test database
```

The e2e tests need a database whose name ends in `_test` (one-time setup):

```bash
docker exec sheikhs-bakers-db psql -U <user> -d <db> -c "CREATE DATABASE sheikhs_bakers_test;"
DATABASE_URL=postgresql://<user>:<password>@localhost:5432/sheikhs_bakers_test pnpm exec prisma migrate deploy
```

They include the client's "last cake" requirement: 50 customers order the
last cake at the same moment and exactly one succeeds.

## Author and copyright

Designed and built by **Muhammad Alian**.

© 2026 Muhammad Alian. All rights reserved. This code is shared publicly for
portfolio viewing only; it may not be copied, reused or redistributed without
written permission.
