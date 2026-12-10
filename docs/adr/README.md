# Architecture Decision Records

ADR-1 to ADR-8 are defined in the SRS (§9). The records below capture
decisions made during implementation where the code differs from, or adds
detail to, the SRS.

| # | Decision | Reason |
|---|---|---|
| ADR-9 | **Integer auto-increment IDs** instead of UUIDs (SRS §11 convention). | Existing data and URLs already used integers. IDs are never secrets: every read checks ownership or branch. Customers see the human-readable `orderNo` (`SB-000123`). |
| ADR-10 | **bcrypt (cost 12)** kept for password hashing instead of argon2id. Passwords are capped at 72 bytes, which is bcrypt's limit. | Existing accounts already use bcrypt. Moving to argon2id can be done later by re-hashing on login, without a forced reset. |
| ADR-11 | **One access token (8 hours, one shift) held in an httpOnly cookie by the Next.js server**, instead of a short access token plus a rotating refresh token. Every request re-reads the user, so deactivation or a role/branch change applies immediately. | Keeps the MVP simple without losing the ability to cut off access. Refresh-token rotation is a Phase 2 item. |
| ADR-12 | **class-validator DTOs** in the API instead of Zod schemas shared with the web. The order state machine lives in one file (`apps/api/src/orders/order-rules.ts`) with unit tests. | The API was already built on class-validator. |
| ADR-13 | **Delivery zones match by area name**: an address's `area` must equal one of the branch's zone names (case-insensitive). The web app offers the zones as a dropdown. | The SRS says "area-based zones" but does not define matching. This is the simplest rule staff can maintain. |
| ADR-14 | **Stock is reduced with one conditional `UPDATE … WHERE stockQty >= qty`** per line, in variant-id order, inside the order transaction. `CHECK (stockQty >= 0)` is a backstop. | The design in SRS §12.2. Proven by the e2e test where 50 customers race for 1 cake. |
| ADR-15 | The API is served under **`/api/v1`**. Signup is `POST /auth/register`; `POST /auth/signup` stays as an alias. Product pages accept an id or a slug. | SRS §13. |
| ADR-16 | **Cash on delivery only** in the MVP. Payment is marked `PAID` when staff move an order to Delivered or Collected. | SRS §25 "Will accept: COD only at go-live". |
| ADR-17 | **Made-to-order items** (e.g. custom cakes) are not stock-counted. They need a scheduled time at least their lead time ahead. Daily capacity limits are not enforced yet. | BR-08 (lead time). Capacity needs input from the client on per-day or per-slot limits. |
