-- Inventory: ingredients, recipes, stock history, low-stock thresholds (AD-05, ST-06, SY-02)

-- CreateEnum
CREATE TYPE "IngredientUnit" AS ENUM ('G', 'ML', 'PCS');

-- CreateEnum
CREATE TYPE "StockItemType" AS ENUM ('PRODUCT', 'INGREDIENT');

-- CreateEnum
CREATE TYPE "StockReason" AS ENUM ('SALE', 'CANCEL_RETURN', 'RESTOCK', 'USAGE', 'WASTE', 'ADJUST');

-- AlterTable
ALTER TABLE "BranchProduct" ADD COLUMN     "lastAlertAt" TIMESTAMP(3),
ADD COLUMN     "lowThreshold" INTEGER NOT NULL DEFAULT 3;

-- CreateTable
CREATE TABLE "Ingredient" (
    "id" SERIAL NOT NULL,
    "name" TEXT NOT NULL,
    "unit" "IngredientUnit" NOT NULL,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Ingredient_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "BranchIngredientStock" (
    "branchId" INTEGER NOT NULL,
    "ingredientId" INTEGER NOT NULL,
    "qty" INTEGER NOT NULL DEFAULT 0,
    "lowThreshold" INTEGER NOT NULL DEFAULT 0,
    "lastAlertAt" TIMESTAMP(3),
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "BranchIngredientStock_pkey" PRIMARY KEY ("branchId","ingredientId")
);

-- CreateTable
CREATE TABLE "Recipe" (
    "id" SERIAL NOT NULL,
    "variantId" INTEGER NOT NULL,
    "ingredientId" INTEGER NOT NULL,
    "qtyPerUnit" INTEGER NOT NULL,

    CONSTRAINT "Recipe_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "StockMovement" (
    "id" SERIAL NOT NULL,
    "branchId" INTEGER NOT NULL,
    "itemType" "StockItemType" NOT NULL,
    "variantId" INTEGER,
    "ingredientId" INTEGER,
    "delta" INTEGER NOT NULL,
    "balanceAfter" INTEGER NOT NULL,
    "reason" "StockReason" NOT NULL,
    "refOrderId" INTEGER,
    "byUserId" INTEGER,
    "note" TEXT,
    "at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "StockMovement_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "Ingredient_name_key" ON "Ingredient"("name");

-- CreateIndex
CREATE UNIQUE INDEX "Recipe_variantId_ingredientId_key" ON "Recipe"("variantId", "ingredientId");

-- CreateIndex
CREATE INDEX "StockMovement_branchId_at_idx" ON "StockMovement"("branchId", "at" DESC);

-- AddForeignKey
ALTER TABLE "BranchIngredientStock" ADD CONSTRAINT "BranchIngredientStock_branchId_fkey" FOREIGN KEY ("branchId") REFERENCES "Branch"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BranchIngredientStock" ADD CONSTRAINT "BranchIngredientStock_ingredientId_fkey" FOREIGN KEY ("ingredientId") REFERENCES "Ingredient"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Recipe" ADD CONSTRAINT "Recipe_variantId_fkey" FOREIGN KEY ("variantId") REFERENCES "ProductVariant"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Recipe" ADD CONSTRAINT "Recipe_ingredientId_fkey" FOREIGN KEY ("ingredientId") REFERENCES "Ingredient"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "StockMovement" ADD CONSTRAINT "StockMovement_branchId_fkey" FOREIGN KEY ("branchId") REFERENCES "Branch"("id") ON DELETE RESTRICT ON UPDATE CASCADE;


-- The database refuses impossible stock even if code has a bug (SRS §11.3)
ALTER TABLE "BranchIngredientStock" ADD CONSTRAINT "BranchIngredientStock_qty_non_negative" CHECK ("qty" >= 0);
ALTER TABLE "BranchIngredientStock" ADD CONSTRAINT "BranchIngredientStock_threshold_non_negative" CHECK ("lowThreshold" >= 0);
ALTER TABLE "BranchProduct" ADD CONSTRAINT "BranchProduct_threshold_non_negative" CHECK ("lowThreshold" >= 0);
ALTER TABLE "Recipe" ADD CONSTRAINT "Recipe_qty_positive" CHECK ("qtyPerUnit" > 0);
ALTER TABLE "StockMovement" ADD CONSTRAINT "StockMovement_one_item" CHECK (("variantId" IS NULL) <> ("ingredientId" IS NULL));
