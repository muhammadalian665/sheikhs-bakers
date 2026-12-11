# Sheikh's Bakers: Multi-Branch Bakery Ordering System

An online ordering and operations system for a bakery with three branches in
Lahore (Johar Town, DHA and Model Town). It replaces orders taken over
WhatsApp, phone calls and a paper notebook with one system:

- a **storefront** where customers browse, order and track deliveries,
- a **staff panel** where each branch receives and processes its own orders,
- an **admin panel** where the owner manages the menu, staff, stock and sales
  across all branches.

It was built from a real client brief, a Software Requirements Specification
(SRS) and a step-by-step development guide.

**Stack:** Next.js 16 · React 19 · NestJS 12 · Prisma 7 · PostgreSQL 17 ·
TypeScript · Vitest · Docker Compose · GitHub Actions

---

## Contents

1. [The problem](#1-the-problem)
2. [The solution at a glance](#2-the-solution-at-a-glance)
3. [Features by user](#3-features-by-user)
4. [Architecture](#4-architecture)
5. [Engineering challenges and how they were solved](#5-engineering-challenges-and-how-they-were-solved)
6. [Data model](#6-data-model)
7. [Order lifecycle](#7-order-lifecycle)
8. [API overview](#8-api-overview)
9. [Security](#9-security)
10. [Testing](#10-testing)
11. [Design](#11-design)
12. [Project structure](#12-project-structure)
13. [Running locally](#13-running-locally)
14. [Key decisions and trade-offs](#14-key-decisions-and-trade-offs)
15. [Status and roadmap](#15-status-and-roadmap)

---

## 1. The problem

The owner runs three bakery branches. Before this system:

- **Orders got lost.** They arrived through WhatsApp, calls and walk-ins and
  were written in a notebook.
- **Stock ran out without warning.** Nobody knew an ingredient was low until
  it was gone.
- **There was no view of the business.** The owner couldn't see which branch
  made money, what sold best or why orders were cancelled.

The brief also raised the risks a real system has to handle:

| Client's question | What it means technically |
|---|---|
| "What if two people order the last chocolate cake at the same time?" | Concurrency control on stock |
| "What if a customer cancels after paying?" | Refunds and order-state rules |
| "Staff will make mistakes, and I need to know who changed what." | An audit trail |
| "Customers will try to hack the site." | Authentication, authorisation, input validation, rate limiting |
| "The site should load fast on cheap phones and slow internet." | Server rendering, small pages, optimised images |

## 2. The solution at a glance

```
 Customers ─────►  Storefront  (browse, cart, checkout, track, reorder)
                       │
 Branch staff ───►  Staff panel (live order board, stock, phone/walk-in orders)
                       │
 Owner (admin) ──►  Admin panel (menu, branches, staff, inventory, reports, audit log)
                       │
                 One API + one PostgreSQL database
                 Every order belongs to exactly one branch
```

All three panels are one Next.js app talking to one NestJS API. Each branch
is a row in the database, and every order, stock level and staff account is
tied to a branch. That one rule is what keeps branch data separate.

## 3. Features by user

### Customers

- **Browse the menu** by category (Cakes, Pastries, Bread, Custom Cakes), with
  prices and availability for the chosen branch.
- **Typo-tolerant search.** "chocolte cake" still finds "Chocolate Fudge
  Cake" (PostgreSQL trigram similarity).
- **Choose a branch.** The choice is remembered, and items sold out at that
  branch are clearly marked.
- **Account:** sign up, log in, edit profile, reset a forgotten password by
  email.
- **Saved addresses** (up to 10, one default). The delivery area is picked
  from the branch's delivery zones.
- **Server-side cart** tied to one branch. Quantities can be changed and
  unavailable items are flagged.
- **Checkout on one screen:** delivery or pickup, address, a time slot (ASAP or
  scheduled up to 7 days ahead), notes, cash on delivery.
- **Order tracking.** A receipt-style page with a status timeline that
  refreshes itself every 15 seconds.
- **Order history, reorder in one click, and cancel** while the order is still
  "Placed".
- **Emails** when an order is placed, delivered or collected, or cancelled.

### Branch staff

- **Live order board** for their branch only, with columns for each status
  and large action buttons for use on a tablet.
- **New-order alerts.** The board checks every 10 seconds without a page
  reload and plays a chime, shows a banner and puts the count in the browser
  tab. The sound can be switched off.
- **Move orders forward** one step at a time, or cancel with a required
  reason.
- **Mark items out of stock** and set product stock for their branch.
- **Enter phone, WhatsApp and walk-in orders.** They go through the same
  order rules as website orders, and the source is shown on the board.
- **Record ingredient stock:** deliveries received, waste and stock counts,
  each with a reason.
- **Ingredient shortage warnings** on orders in preparation.
- **Branch reports** for branch managers.

### Owner (admin)

- **Dashboard:** sales per branch with a date range, orders by status, best
  sellers, and cancelled orders with reasons.
- **Menu management:** categories, products, sizes (variants), photos, prices
  per size and per-branch price overrides.
- **Branch management:** opening hours, delivery zones with fee and minimum
  order, and deactivation instead of deletion.
- **Staff management:** create staff and branch-manager accounts, deactivate
  them, send password-reset links.
- **Inventory:** ingredients per branch with stock levels, alert thresholds,
  recipes for each product size and the stock movement history.
- **Low-stock email alerts,** at most once a day per item.
- **Reports:** filter by date, branch and payment method; export to CSV
  (opens in Excel) or a printable PDF summary.
- **Audit log viewer:** who changed what and when, with before and after
  values, filterable by user, entity and date.

## 4. Architecture

```mermaid
flowchart LR
    B[Browser<br/>customer / staff / admin] -->|HTML, Server Actions| W[Next.js 16 server<br/>apps/web]
    W -->|REST + Bearer token<br/>/api/v1| A[NestJS 12 API<br/>apps/api]
    A -->|Prisma 7| P[(PostgreSQL 17)]
    A -->|outbox worker| M[SMTP<br/>Mailpit locally]
```

**How a request flows:**

1. The browser only talks to the **Next.js server**. It never calls the API
   directly and never sees an API token.
2. When a user logs in, the Next.js server stores the API token in an
   **httpOnly cookie**, which JavaScript in the page can't read.
3. Pages are **rendered on the server**. Next.js reads the cookie, calls the
   API with the token and sends finished HTML to the phone. Forms use
   **Server Actions**, so most pages need little JavaScript.
4. The **API** checks the token, the user's role and the user's branch on
   every request, then reads and writes PostgreSQL through Prisma.
5. Emails are not sent during the request. They are written to an **outbox
   table** in the same database transaction, and a background worker sends
   them.

### Tech stack and why

| Layer | Choice | Why |
|---|---|---|
| Web | **Next.js 16 (App Router), React 19, Tailwind CSS 4** | Server rendering for fast first loads on slow phones; Server Actions remove the need for a separate client-side API layer |
| API | **NestJS 12 (ESM)** | Clear modules, guards for roles, pipes for validation and dependency injection that is easy to test |
| Database | **PostgreSQL 17** | Real transactions, row-level locking, CHECK constraints and trigram search, all of which the stock and search rules rely on |
| ORM | **Prisma 7** with the `pg` driver adapter | Type-safe queries, plus raw SQL where atomic updates need it |
| Validation | **class-validator DTOs** | Every request body is checked and unknown fields are rejected |
| Auth | **JWT** in an httpOnly cookie, **bcrypt** hashing | See [Security](#9-security) |
| Email | **Nodemailer**, transactional outbox | Emails survive a crash or a mail-server outage |
| Tests | **Vitest + Supertest** against a real PostgreSQL test database | Concurrency and transactions can only be proven against a real database |
| Infra | **Docker Compose** (PostgreSQL, Redis, Mailpit), **GitHub Actions** CI | Same database locally and in CI; every push is linted, type-checked, tested and built |

## 5. Engineering challenges and how they were solved

### 5.1 The last chocolate cake (concurrency)

**Problem.** Two customers press "Place order" for the last cake at the same
moment. A naive "read stock, check it, then write" lets both read `1`, both
pass the check and both buy the cake.

**Solution.** Stock is reduced with a single conditional SQL statement inside
the order transaction:

```sql
UPDATE "BranchProduct"
SET    "stockQty" = "stockQty" - $qty
WHERE  "branchId" = $branch AND "variantId" = $variant
  AND  "stockQty" >= $qty;          -- only succeeds if enough is left
```

- PostgreSQL locks the row while it updates it, so the second buyer waits,
  then sees that the stock is now `0`. Their update matches **0 rows**, the
  whole order is rolled back and they get a clear "just sold out" message
  naming the item.
- Lines are updated **in a fixed order (by variant id)**, so two orders for
  the same items can't deadlock each other.
- A database rule, `CHECK (stockQty >= 0)`, is a second safety net: even a
  bug elsewhere can't push stock below zero.

**Proof.** An automated test creates 50 customers who all order the last cake
at the same time. Exactly **1 order succeeds and 49 are refused**, and stock
ends at exactly 0. It runs in CI on every push.

### 5.2 Double-clicks and retries (idempotency)

**Problem.** On a slow connection a customer taps "Place order" twice, or the
browser retries, and two orders are created.

**Solution.** Each checkout carries a unique **Idempotency-Key**. The
database has a unique constraint on it, so a repeated request returns the
**original order** instead of creating a new one. Staff-entered orders work
the same way. A test confirms that the same key never creates two orders.

### 5.3 Price tampering

**Problem.** A user edits the request and sends a lower price.

**Solution.** The client never sends prices. The API recalculates every line
from the database: the size's price, the branch's override, the delivery fee
from the zone, the minimum order and the cash-on-delivery limit. Each order
line stores a **price snapshot**, so later menu changes never alter past
orders. A test sends a fake price and confirms it is ignored.

### 5.4 Keeping branches separate (authorisation)

**Problem.** Staff at one branch must never see or change another branch's
orders, even by guessing an order id.

**Solution.**

- One reusable helper, `scopeBranch(user, requestedBranch)`, adds the staff
  member's own branch to every staff query. Staff code doesn't take a branch
  from the request.
- The token guard **re-reads the user on every request**. Deactivating a
  staff account, or changing their role or branch, applies immediately rather
  than when their token expires.
- Customers can only read their own orders and addresses; every read checks
  ownership.

Tests check that staff from branch A get nothing from branch B, both through
lists and through direct order ids.

### 5.5 "Who changed what?" (audit trail)

Every important action writes an **audit log entry**: logins, failed logins,
password resets, price and menu changes, branch changes, order status
changes, cancellations, staff account changes and stock movements. Entries
record the user, action, entity, before and after values and IP address.

The entry is written **inside the same database transaction** as the change.
If the change is rolled back, so is the log entry, and a change can't be saved
without its log entry. The owner searches the log in the admin panel.

### 5.6 Order rules as a state machine

Order statuses follow fixed paths (see [Order lifecycle](#7-order-lifecycle)).
All rules live in one small, unit-tested file (`order-rules.ts`): which status
can follow which, who may cancel when, the cash-on-delivery limit (PKR 15,000)
and scheduling limits. Skipping a step (for example Placed → Delivered) is
refused with a `409 Conflict`. Every change is saved to the order's status
history, which is what the customer's timeline shows.

### 5.7 Emails that never get lost (transactional outbox)

**Problem.** If an email is sent during checkout and the mail server is down,
either checkout fails or the email is silently lost.

**Solution.** The order transaction writes a row to a **Notification
(outbox) table**. A background worker picks up pending rows every 10 seconds
using `SELECT … FOR UPDATE SKIP LOCKED`, so several API instances can run
without sending the same email twice. A failed send is retried with growing
delays (2, 4, 8 and 16 minutes), up to 5 attempts in total. Checkout never
waits for the mail server.

### 5.8 Inventory without blocking the kitchen

- Each product size has a **recipe** (for example 250 g flour and 2 eggs per
  cake).
- When staff move an order to **Preparing**, the recipe quantities are
  deducted from that branch's ingredient stock in the same transaction.
  Orders cancelled before preparing deduct nothing.
- If an ingredient would go below zero, the order still proceeds: the kitchen
  is never blocked by a counting error. Stock stops at zero, the shortfall is
  recorded and staff see a shortage warning.
- After each movement the system compares stock with the alert threshold. The
  owner gets **one low-stock email per item per 24 hours**, so they aren't
  spammed.

### 5.9 Money, time and the local market

- **Money is stored as whole paisa (integers),** never floating point, so
  totals never gain rounding errors.
- **Opening hours, "today" and daily reports use Pakistan time
  (Asia/Karachi, UTC+5),** whatever timezone the server runs in.
- Phone numbers are validated in Pakistani formats, and the copy uses local
  terms (PKR, cash on delivery, area names).

### 5.10 Fast on cheap phones

- Menu and product pages are **rendered on the server**, so the phone receives
  ready HTML instead of building the page with JavaScript.
- Slow data is wrapped in `<Suspense>` with skeleton placeholders, so the page
  shell appears immediately.
- Images are served by Next.js at fixed sizes, so layouts don't jump while
  they load.
- Forms work through Server Actions with little client-side JavaScript.

## 6. Data model

There are 20 tables. The main ones and their relationships:

```mermaid
erDiagram
    Branch ||--o{ DeliveryZone : has
    Branch ||--o{ BranchProduct : stocks
    Branch ||--o{ User : employs
    Branch ||--o{ Order : receives
    Category ||--o{ Product : groups
    Product ||--o{ ProductVariant : "sizes"
    ProductVariant ||--o{ BranchProduct : "price & stock per branch"
    User ||--o{ Address : saves
    User ||--o| Cart : owns
    Cart ||--o{ CartItem : contains
    User ||--o{ Order : places
    Order ||--o{ OrderItem : contains
    Order ||--o{ OrderStatusHistory : "timeline"
    Ingredient ||--o{ BranchIngredientStock : "stock per branch"
    Ingredient ||--o{ Recipe : "used in"
    ProductVariant ||--o{ Recipe : "made from"
    Ingredient ||--o{ StockMovement : "movements"
    User ||--o{ AuditLog : "actions"
```

The other tables are `Notification` (the email outbox) and
`PasswordResetToken`.

**Rules enforced by the database itself,** not just the code:

- Product stock and ingredient stock can never go below zero (`CHECK`).
- Prices must be positive; delivery fees and minimum orders can't be
  negative.
- An order's total must equal its subtotal plus its delivery fee.
- Cart quantities stay between 1 and 20 per line.
- Staff and branch-manager accounts must belong to a branch.
- Idempotency keys and order numbers are unique.
- Indexes cover the hot queries: orders by branch and status, orders by
  customer, and a trigram index for product search.

## 7. Order lifecycle

```mermaid
stateDiagram-v2
    [*] --> PLACED
    PLACED --> PREPARING
    PREPARING --> OUT_FOR_DELIVERY : delivery
    OUT_FOR_DELIVERY --> DELIVERED
    PREPARING --> READY_FOR_PICKUP : pickup
    READY_FOR_PICKUP --> COLLECTED
    PLACED --> CANCELLED : customer, staff or admin
    PREPARING --> CANCELLED : staff or admin, with reason
    OUT_FOR_DELIVERY --> CANCELLED : staff or admin, with reason
    READY_FOR_PICKUP --> CANCELLED : staff or admin, with reason
    DELIVERED --> [*]
    COLLECTED --> [*]
    CANCELLED --> [*]
```

- Orders move **one step at a time**. Anything else is refused.
- **Customers can cancel only while the order is Placed.** Staff and admin can
  cancel later, but must give a reason.
- Cancelling **returns the stock** in the same transaction and emails the
  customer.
- Cash-on-delivery orders are marked **paid** when they reach Delivered or
  Collected.

## 8. API overview

All routes are under `/api/v1`. Errors share one shape:
`{ "error": { "code", "message", "details", "requestId" } }`.

| Area | Routes | Who |
|---|---|---|
| Auth | `POST /auth/register`, `/auth/login`, `/auth/forgot-password`, `/auth/reset-password`; `GET/PATCH /auth/profile` | Public / signed in |
| Branches | `GET /branches`, `/branches/:id`, `/branches/my-branch` | Public / staff |
| Menu | `GET /categories`, `GET /products?category=&q=&branchId=`, `GET /products/:idOrSlug` | Public |
| Cart | `GET /cart`, `PUT /cart/branch`, `POST/PATCH/DELETE /cart/items…`, `DELETE /cart` | Customer |
| Addresses | `GET/POST/PATCH/DELETE /me/addresses` | Customer |
| Orders | `POST /orders` (Idempotency-Key), `GET /orders/me`, `GET /orders/:id`, `POST /orders/:id/cancel`, `POST /orders/:id/reorder` | Customer |
| Staff orders | `GET /staff/orders`, `POST /staff/orders` (phone/walk-in), `PATCH /staff/orders/:id/status` | Staff (own branch) |
| Staff menu and stock | `GET/PATCH /staff/products`, `GET /staff/inventory`, `POST/GET /staff/inventory/movements` | Staff (own branch) |
| Reports | `GET /staff/reports/summary`, `GET /admin/reports/summary`, `/range`, `/export` (CSV) | Manager / admin |
| Admin | `/admin/branches` (+ zones), `/admin/products`, `/admin/categories`, `/admin/users`, `/admin/inventory` (ingredients, recipes), `/admin/audit-logs` | Admin |
| Health | `GET /health/live`, `GET /health/ready` | Monitoring |

## 9. Security

| Threat | Protection |
|---|---|
| Stolen passwords | Hashed with **bcrypt (cost 12)**. Failed logins take the same time whether or not the email exists, so accounts can't be discovered by timing |
| Password guessing | **Rate limits:** login 5/min, sign-up 3/min, password reset 3/min, orders 10/min, 100/min overall per client |
| Token theft through scripts | The token lives in an **httpOnly, SameSite=Lax cookie** on the Next.js server; page JavaScript can't read it |
| Fired staff keep access | Every request re-reads the account. Deactivation applies instantly, and a password reset ends older sessions |
| Seeing another branch's or customer's data | Branch scoping on every staff query and ownership checks on every customer read, all covered by tests |
| Role abuse | `@Roles()` guard on every protected route; customers get `403` on staff and admin routes |
| Malicious input | Every request body is validated; unknown fields are rejected; queries are parameterised (no SQL injection) |
| Cross-site attacks | **Helmet** security headers, a strict **CORS allow-list** and Next.js Server Actions' built-in origin check |
| Price tampering and replays | Server-side pricing and idempotency keys (see section 5) |
| Password reset abuse | Single-use links that expire after 30 minutes, stored only as a SHA-256 hash; the same reply whether or not the email exists |
| Weak configuration | The API refuses to start without a database URL or with a JWT secret shorter than 32 characters |
| Tracing problems | Every response carries an `X-Request-Id` that also appears in error bodies |

## 10. Testing

**114 automated tests**, all running in GitHub Actions on every push against a
real PostgreSQL database.

| Suite | Tests | Covers |
|---|---|---|
| API unit tests | 45 | Order state machine, auth service, role, branch and token guards, rate-limit guard, config validation, email templates, CSV export |
| API end-to-end tests | 69 | The flows below, through the HTTP API against a real database |

Highlights of the end-to-end suite:

- **50 customers race for 1 cake: exactly one order succeeds.**
- The same idempotency key never creates two orders.
- A fake price in the request is ignored.
- Pickup orders skip the address; deliveries outside the zones are refused.
- Customers can't see each other's orders; staff can't see other branches.
- Invalid status jumps are refused, and history is written.
- Cancelling returns stock; customers can't cancel after Preparing.
- Recipe deduction when an order starts preparing, shortage handling and
  low-stock alerts once per day.
- Phone and walk-in orders follow the same stock and idempotency rules.
- Report and CSV totals match the orders.
- Password reset links are single-use and expire.
- Emails are queued exactly once per order event.

The CI pipeline runs: install → Prisma migrate → lint → type-check → unit tests
→ end-to-end tests → production build of both apps.

## 11. Design

The visual identity is based on a bakery's **printed paper goods**: colour
bands like a cake box, product cards that look like counter price tags and an
order page laid out like a receipt.

- **Colours:** white paper, cocoa brown (`#3a1f15`) for text and panels,
  butter yellow (`#f3cf62`) as a support colour, and strawberry red
  (`#c42d44`) used only for actions.
- **Type:** Rozha One for headings, the system sans-serif for body text.
- **Mobile-first:** checked at 390 px (phone) and 1366 px (laptop), with large
  touch targets on the staff board for tablets.

## 12. Project structure

```
sheikhs-bakers/
├── apps/
│   ├── api/                    NestJS API
│   │   ├── prisma/             schema.prisma + hand-written SQL migrations
│   │   ├── src/
│   │   │   ├── auth/           login, register, password reset, guards
│   │   │   ├── orders/         checkout, order rules, staff order board
│   │   │   ├── inventory/      ingredients, recipes, stock, low-stock alerts
│   │   │   ├── notifications/  email outbox + worker
│   │   │   ├── audit/          audit log service + viewer
│   │   │   ├── reports/        dashboard, CSV export
│   │   │   ├── branches/ products/ categories/ cart/ addresses/ users/
│   │   │   ├── common/         error filter, request id, branch scoping
│   │   │   └── seed.ts         sample branches, menu and accounts
│   │   └── test/               end-to-end tests
│   └── web/                    Next.js app
│       ├── app/                storefront, /staff, /admin, Server Actions
│       ├── components/         shared UI
│       └── lib/                API client, session, formatting
├── infra/docker-compose.yml    PostgreSQL, Redis, Mailpit
├── docs/adr/                   architecture decision records
└── .github/workflows/ci.yml    CI pipeline
```

## 13. Running locally

Requirements: Node 24, pnpm and Docker. Full instructions are in
[README.md](README.md). In short:

```bash
pnpm install
cp .env.example .env && cp apps/api/.env.example apps/api/.env && cp apps/web/.env.example apps/web/.env.local
pnpm services                                   # PostgreSQL, Redis, Mailpit
cd apps/api && pnpm exec prisma migrate deploy && pnpm build && SEED_PASSWORD=… pnpm db:seed
cd ../.. && pnpm dev                            # API on :4000, web on :3000
```

Emails sent locally land in Mailpit at `http://localhost:8025`. The seeded
menu, prices and delivery areas are sample data.

## 14. Key decisions and trade-offs

Each decision is recorded in [docs/adr](docs/adr/README.md).

| Decision | Trade-off |
|---|---|
| A conditional `UPDATE` for stock instead of locking rows first | Simpler and faster under load; correctness is proven by the 50-customer race test |
| The browser never talks to the API; the Next.js server holds the token | The token can't be stolen by page scripts, and the API needs no cookies or CSRF tokens |
| One 8-hour session (one shift) instead of short tokens with refresh rotation | Simpler for the MVP; instant cut-off is kept because every request re-checks the account. Refresh rotation is planned |
| bcrypt instead of argon2id | Existing accounts already used bcrypt; it can be upgraded later by re-hashing at login |
| Delivery zones matched by area name | Easy for staff to maintain; map-based zones can come later |
| Cash on delivery only at launch | Matches the client's go-live scope; online payments are the next phase |
| Polling (10 s for staff, 15 s for customers) instead of WebSockets | Works on any network and hosting setup; WebSockets are planned for Phase 3 |
| Integer ids instead of UUIDs | Ids are never trusted. Every read checks ownership or branch, and customers see readable order numbers (`SB-000123`) |
| Hand-written SQL migrations | Full control over CHECK constraints, trigram indexes and data back-fills |

## 15. Status and roadmap

### Done

- Customer storefront: menu, search, branches, cart, addresses, checkout,
  tracking, history, reorder and cancellation.
- Staff panel: live order board with alerts, status updates, availability,
  phone/WhatsApp/walk-in orders and ingredient stock.
- Admin panel: dashboard, menu and prices, branches and zones, staff accounts,
  inventory with recipes and low-stock alerts, CSV and PDF reports, audit log.
- Email notifications through a reliable outbox.
- Concurrency-safe ordering, idempotency, server-side pricing, branch
  isolation, rate limiting, validation and security headers.
- 114 automated tests and a CI pipeline.

### Next

- **Online payments** (JazzCash, Easypaisa and card, in sandbox), with stock
  held during payment and **refunds** for paid cancellations.
- **Deployment** with HTTPS, daily database backups and error monitoring.
- Refresh-token rotation and two-factor login for the admin.
- Printable kitchen slips and customer search by phone for staff orders.
- Browser-level end-to-end tests and a Lighthouse performance budget.

### Phase 3

- Live updates over **WebSockets** instead of polling.
- A **background job queue** (BullMQ on Redis) with retries.
- **Image uploads** with automatic resizing.
- **Caching** of the menu and dashboard.
- **Custom cake requests** with photos and a quote-and-advance-payment flow.
- An **AI chatbot** that answers menu and delivery questions from live data.
- **Demand forecasting** ("you'll sell about 40 brownies on Friday").
