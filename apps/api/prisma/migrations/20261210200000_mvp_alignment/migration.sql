-- MVP alignment with the client SRS.
-- Hand-written so existing data is preserved:
--   * each product's price becomes a "Regular" variant
--   * product availability is copied to every branch
--   * cart items are moved from products to the new variants

-- Enums
CREATE TYPE "OrderStatus" AS ENUM ('PLACED', 'PREPARING', 'OUT_FOR_DELIVERY', 'DELIVERED', 'READY_FOR_PICKUP', 'COLLECTED', 'CANCELLED');
CREATE TYPE "Fulfilment" AS ENUM ('DELIVERY', 'PICKUP');
CREATE TYPE "OrderSource" AS ENUM ('WEB', 'PHONE', 'WHATSAPP', 'WALK_IN');
CREATE TYPE "PaymentMethod" AS ENUM ('COD');
CREATE TYPE "PaymentStatus" AS ENUM ('PENDING', 'PAID');

-- Branch: contact details, hours, soft delete (AD-02, BR-06)
ALTER TABLE "Branch" ADD COLUMN "closesAt" TEXT,
ADD COLUMN "isActive" BOOLEAN NOT NULL DEFAULT true,
ADD COLUMN "opensAt" TEXT,
ADD COLUMN "phone" TEXT;

-- User: deactivation (AD-03, BR-06); emails are stored lower-case
ALTER TABLE "User" ADD COLUMN "isActive" BOOLEAN NOT NULL DEFAULT true;
UPDATE "User" SET "email" = lower(trim("email"));

-- Category: slug, ordering, soft delete
ALTER TABLE "Category" ADD COLUMN "isActive" BOOLEAN NOT NULL DEFAULT true,
ADD COLUMN "slug" TEXT,
ADD COLUMN "sortOrder" INTEGER NOT NULL DEFAULT 0;
UPDATE "Category" SET "slug" = trim(both '-' from regexp_replace(lower("name"), '[^a-z0-9]+', '-', 'g')) || '-' || "id";
ALTER TABLE "Category" ALTER COLUMN "slug" SET NOT NULL;

-- Product: slug, made-to-order, soft delete (price moves to variants below)
ALTER TABLE "Product" ADD COLUMN "isActive" BOOLEAN NOT NULL DEFAULT true,
ADD COLUMN "isMadeToOrder" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN "leadTimeMinutes" INTEGER NOT NULL DEFAULT 60,
ADD COLUMN "slug" TEXT;
UPDATE "Product" SET "slug" = trim(both '-' from regexp_replace(lower("name"), '[^a-z0-9]+', '-', 'g')) || '-' || "id";
ALTER TABLE "Product" ALTER COLUMN "slug" SET NOT NULL;

-- Variants (sizes) carry the price
CREATE TABLE "ProductVariant" (
    "id" SERIAL NOT NULL,
    "productId" INTEGER NOT NULL,
    "label" TEXT NOT NULL,
    "pricePaisa" INTEGER NOT NULL,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "ProductVariant_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "ProductVariant_price_positive" CHECK ("pricePaisa" > 0)
);
INSERT INTO "ProductVariant" ("productId", "label", "pricePaisa", "updatedAt")
SELECT "id", 'Regular', "price", CURRENT_TIMESTAMP FROM "Product";

-- Per-branch availability and stock
CREATE TABLE "BranchProduct" (
    "branchId" INTEGER NOT NULL,
    "variantId" INTEGER NOT NULL,
    "priceOverridePaisa" INTEGER,
    "stockQty" INTEGER NOT NULL DEFAULT 0,
    "isAvailable" BOOLEAN NOT NULL DEFAULT true,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "BranchProduct_pkey" PRIMARY KEY ("branchId","variantId"),
    -- BR-02 backstop: the database refuses to oversell even if code has a bug
    CONSTRAINT "BranchProduct_stock_non_negative" CHECK ("stockQty" >= 0),
    CONSTRAINT "BranchProduct_override_positive" CHECK ("priceOverridePaisa" IS NULL OR "priceOverridePaisa" > 0)
);
INSERT INTO "BranchProduct" ("branchId", "variantId", "isAvailable", "updatedAt")
SELECT b."id", v."id", p."isAvailable", CURRENT_TIMESTAMP
FROM "Branch" b CROSS JOIN "ProductVariant" v JOIN "Product" p ON p."id" = v."productId";

ALTER TABLE "Product" DROP COLUMN "isAvailable", DROP COLUMN "price";

-- Cart: branch + items move from product to variant
ALTER TABLE "Cart" ADD COLUMN "branchId" INTEGER;
ALTER TABLE "CartItem" DROP CONSTRAINT "CartItem_productId_fkey";
DROP INDEX "CartItem_cartId_productId_key";
ALTER TABLE "CartItem" ADD COLUMN "variantId" INTEGER;
UPDATE "CartItem" ci SET "variantId" = v."id"
FROM "ProductVariant" v WHERE v."productId" = ci."productId";
ALTER TABLE "CartItem" ALTER COLUMN "variantId" SET NOT NULL;
ALTER TABLE "CartItem" DROP COLUMN "productId";
ALTER TABLE "CartItem" ADD CONSTRAINT "CartItem_quantity_range" CHECK ("quantity" BETWEEN 1 AND 20);

-- Delivery zones (AD-02, BR-09)
CREATE TABLE "DeliveryZone" (
    "id" SERIAL NOT NULL,
    "branchId" INTEGER NOT NULL,
    "name" TEXT NOT NULL,
    "feePaisa" INTEGER NOT NULL,
    "minOrderPaisa" INTEGER NOT NULL DEFAULT 100000,
    "estMinutes" INTEGER NOT NULL DEFAULT 45,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "DeliveryZone_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "DeliveryZone_fee_non_negative" CHECK ("feePaisa" >= 0 AND "minOrderPaisa" >= 0)
);

-- Orders
CREATE SEQUENCE "order_no_seq";

CREATE TABLE "Order" (
    "id" SERIAL NOT NULL,
    "orderNo" TEXT NOT NULL DEFAULT ('SB-'::text || lpad((nextval('order_no_seq'::regclass))::text, 6, '0'::text)),
    "userId" INTEGER,
    "branchId" INTEGER NOT NULL,
    "source" "OrderSource" NOT NULL DEFAULT 'WEB',
    "fulfilment" "Fulfilment" NOT NULL,
    "status" "OrderStatus" NOT NULL DEFAULT 'PLACED',
    "paymentMethod" "PaymentMethod" NOT NULL DEFAULT 'COD',
    "paymentStatus" "PaymentStatus" NOT NULL DEFAULT 'PENDING',
    "subtotalPaisa" INTEGER NOT NULL,
    "deliveryFeePaisa" INTEGER NOT NULL DEFAULT 0,
    "totalPaisa" INTEGER NOT NULL,
    "customerName" TEXT NOT NULL,
    "customerPhone" TEXT,
    "addressSnapshot" JSONB,
    "deliveryZoneId" INTEGER,
    "scheduledFor" TIMESTAMP(3),
    "notes" TEXT,
    "idempotencyKey" TEXT,
    "cancelledReason" TEXT,
    "cancelledById" INTEGER,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "Order_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "Order_totals_valid" CHECK ("subtotalPaisa" >= 0 AND "deliveryFeePaisa" >= 0 AND "totalPaisa" = "subtotalPaisa" + "deliveryFeePaisa")
);

CREATE TABLE "OrderItem" (
    "id" SERIAL NOT NULL,
    "orderId" INTEGER NOT NULL,
    "variantId" INTEGER NOT NULL,
    "productId" INTEGER NOT NULL,
    "nameSnapshot" TEXT NOT NULL,
    "variantLabel" TEXT NOT NULL,
    "unitPricePaisa" INTEGER NOT NULL,
    "qty" INTEGER NOT NULL,
    "lineTotalPaisa" INTEGER NOT NULL,
    "isMadeToOrder" BOOLEAN NOT NULL DEFAULT false,
    CONSTRAINT "OrderItem_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "OrderItem_qty_positive" CHECK ("qty" > 0)
);

CREATE TABLE "OrderStatusHistory" (
    "id" SERIAL NOT NULL,
    "orderId" INTEGER NOT NULL,
    "fromStatus" "OrderStatus",
    "toStatus" "OrderStatus" NOT NULL,
    "changedById" INTEGER,
    "note" TEXT,
    "changedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "OrderStatusHistory_pkey" PRIMARY KEY ("id")
);

-- Audit log (SY-03, ADR-7)
CREATE TABLE "AuditLog" (
    "id" SERIAL NOT NULL,
    "actorId" INTEGER,
    "actorRole" TEXT,
    "action" TEXT NOT NULL,
    "entity" TEXT NOT NULL,
    "entityId" TEXT,
    "before" JSONB,
    "after" JSONB,
    "ip" TEXT,
    "at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "AuditLog_pkey" PRIMARY KEY ("id")
);

CREATE FUNCTION audit_log_append_only() RETURNS trigger AS $$
BEGIN
  RAISE EXCEPTION 'AuditLog is append-only';
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER "AuditLog_no_update_delete"
BEFORE UPDATE OR DELETE ON "AuditLog"
FOR EACH ROW EXECUTE FUNCTION audit_log_append_only();

-- Indexes
CREATE UNIQUE INDEX "DeliveryZone_branchId_name_key" ON "DeliveryZone"("branchId", "name");
CREATE INDEX "ProductVariant_productId_idx" ON "ProductVariant"("productId");
CREATE UNIQUE INDEX "Order_orderNo_key" ON "Order"("orderNo");
CREATE UNIQUE INDEX "Order_idempotencyKey_key" ON "Order"("idempotencyKey");
CREATE INDEX "Order_branchId_status_createdAt_idx" ON "Order"("branchId", "status", "createdAt" DESC);
CREATE INDEX "Order_userId_createdAt_idx" ON "Order"("userId", "createdAt" DESC);
CREATE INDEX "OrderItem_orderId_idx" ON "OrderItem"("orderId");
CREATE INDEX "OrderStatusHistory_orderId_idx" ON "OrderStatusHistory"("orderId");
CREATE INDEX "AuditLog_entity_entityId_idx" ON "AuditLog"("entity", "entityId");
CREATE INDEX "AuditLog_at_idx" ON "AuditLog"("at" DESC);
CREATE UNIQUE INDEX "CartItem_cartId_variantId_key" ON "CartItem"("cartId", "variantId");
CREATE UNIQUE INDEX "Category_slug_key" ON "Category"("slug");
CREATE UNIQUE INDEX "Product_slug_key" ON "Product"("slug");
CREATE INDEX "Product_categoryId_idx" ON "Product"("categoryId");

-- Foreign keys
ALTER TABLE "DeliveryZone" ADD CONSTRAINT "DeliveryZone_branchId_fkey" FOREIGN KEY ("branchId") REFERENCES "Branch"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "ProductVariant" ADD CONSTRAINT "ProductVariant_productId_fkey" FOREIGN KEY ("productId") REFERENCES "Product"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "BranchProduct" ADD CONSTRAINT "BranchProduct_branchId_fkey" FOREIGN KEY ("branchId") REFERENCES "Branch"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "BranchProduct" ADD CONSTRAINT "BranchProduct_variantId_fkey" FOREIGN KEY ("variantId") REFERENCES "ProductVariant"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "Cart" ADD CONSTRAINT "Cart_branchId_fkey" FOREIGN KEY ("branchId") REFERENCES "Branch"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "CartItem" ADD CONSTRAINT "CartItem_variantId_fkey" FOREIGN KEY ("variantId") REFERENCES "ProductVariant"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "Order" ADD CONSTRAINT "Order_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "Order" ADD CONSTRAINT "Order_branchId_fkey" FOREIGN KEY ("branchId") REFERENCES "Branch"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "Order" ADD CONSTRAINT "Order_deliveryZoneId_fkey" FOREIGN KEY ("deliveryZoneId") REFERENCES "DeliveryZone"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "OrderItem" ADD CONSTRAINT "OrderItem_orderId_fkey" FOREIGN KEY ("orderId") REFERENCES "Order"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "OrderItem" ADD CONSTRAINT "OrderItem_variantId_fkey" FOREIGN KEY ("variantId") REFERENCES "ProductVariant"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "OrderStatusHistory" ADD CONSTRAINT "OrderStatusHistory_orderId_fkey" FOREIGN KEY ("orderId") REFERENCES "Order"("id") ON DELETE CASCADE ON UPDATE CASCADE;
