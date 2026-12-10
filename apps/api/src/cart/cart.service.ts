import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';
import { isCheckViolation, isUniqueViolation } from '../common/prisma-errors.js';
import { MAX_QTY_PER_ITEM } from './dto/cart.dto.js';

const CART_INCLUDE = {
  branch: { select: { id: true, name: true, isActive: true } },
  items: {
    orderBy: { createdAt: 'asc' },
    include: {
      variant: {
        include: {
          product: {
            select: {
              id: true,
              name: true,
              slug: true,
              imageUrl: true,
              isActive: true,
              isMadeToOrder: true,
              leadTimeMinutes: true,
              category: { select: { isActive: true, name: true } },
            },
          },
          branchProducts: true,
        },
      },
    },
  },
} as const;

@Injectable()
export class CartService {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * Server-side cart (CU-06). Prices are always recalculated from the
   * branch's current price. Items that can't be sold right now are flagged
   * and left out of the subtotal instead of being silently charged.
   */
  async getCart(userId: number) {
    const cart = await this.prisma.cart.upsert({
      where: { userId },
      update: {},
      create: { userId },
      include: CART_INCLUDE,
    });

    const branchId = cart.branch?.isActive ? cart.branch.id : null;

    const items = cart.items.map((item) => {
      const { variant } = item;
      const { product } = variant;
      const row = branchId
        ? variant.branchProducts.find((bp) => bp.branchId === branchId)
        : undefined;
      const unitPricePaisa = row?.priceOverridePaisa ?? variant.pricePaisa;

      let unavailableReason: string | null = null;
      if (!product.isActive || !variant.isActive || !product.category.isActive) {
        unavailableReason = 'No longer on the menu';
      } else if (branchId && (!row || !row.isAvailable)) {
        unavailableReason = 'Not available at this branch';
      } else if (branchId && !product.isMadeToOrder && row!.stockQty < item.quantity) {
        unavailableReason =
          row!.stockQty > 0 ? `Only ${row!.stockQty} left` : 'Sold out';
      }

      return {
        variantId: variant.id,
        productId: product.id,
        name: product.name,
        slug: product.slug,
        imageUrl: product.imageUrl,
        categoryName: product.category.name,
        label: variant.label,
        isMadeToOrder: product.isMadeToOrder,
        leadTimeMinutes: product.leadTimeMinutes,
        quantity: item.quantity,
        unitPricePaisa,
        lineTotalPaisa: unitPricePaisa * item.quantity,
        available: unavailableReason === null,
        unavailableReason,
      };
    });

    const sellable = items.filter((i) => i.available);

    return {
      id: cart.id,
      branch: branchId ? { id: cart.branch!.id, name: cart.branch!.name } : null,
      items,
      itemCount: sellable.reduce((n, i) => n + i.quantity, 0),
      subtotalPaisa: sellable.reduce((sum, i) => sum + i.lineTotalPaisa, 0),
      hasUnavailableItems: sellable.length !== items.length,
    };
  }

  private async cartId(userId: number) {
    const cart = await this.prisma.cart.upsert({
      where: { userId },
      update: {},
      create: { userId },
      select: { id: true },
    });
    return cart.id;
  }

  /** The branch whose stock and prices apply (BR-01). */
  async setBranch(userId: number, branchId: number) {
    const branch = await this.prisma.branch.findFirst({
      where: { id: branchId, isActive: true },
    });
    if (!branch) throw new NotFoundException('Branch not found');

    await this.prisma.cart.upsert({
      where: { userId },
      update: { branchId },
      create: { userId, branchId },
    });
    return this.getCart(userId);
  }

  async addToCart(userId: number, variantId: number, quantity: number) {
    const variant = await this.prisma.productVariant.findFirst({
      where: {
        id: variantId,
        isActive: true,
        product: { isActive: true, category: { isActive: true } },
      },
    });
    if (!variant) throw new NotFoundException('Product not found');

    const cartId = await this.cartId(userId);
    const cart = await this.prisma.cart.findUniqueOrThrow({ where: { id: cartId } });

    if (cart.branchId) {
      const row = await this.prisma.branchProduct.findUnique({
        where: { branchId_variantId: { branchId: cart.branchId, variantId } },
      });
      if (!row || !row.isAvailable) {
        throw new ConflictException('This item is not available at your selected branch');
      }
    }

    // Atomic: the increment and the CHECK (quantity BETWEEN 1 AND 20)
    // happen in one statement, so two quick taps can't exceed the cap.
    // A second attempt covers losing a race with a parallel first add.
    for (let attempt = 1; ; attempt++) {
      try {
        await this.prisma.cartItem.upsert({
          where: { cartId_variantId: { cartId, variantId } },
          update: { quantity: { increment: quantity } },
          create: { cartId, variantId, quantity },
        });
        break;
      } catch (error) {
        if (isCheckViolation(error)) {
          throw new BadRequestException(
            `Maximum ${MAX_QTY_PER_ITEM} units of a product are allowed in the cart`,
          );
        }
        if (isUniqueViolation(error) && attempt === 1) continue;
        throw error;
      }
    }

    return this.getCart(userId);
  }

  async updateQuantity(userId: number, variantId: number, quantity: number) {
    const cartId = await this.cartId(userId);
    const updated = await this.prisma.cartItem.updateMany({
      where: { cartId, variantId },
      data: { quantity },
    });
    if (updated.count === 0) throw new NotFoundException('Product not found in cart');

    return this.getCart(userId);
  }

  async removeFromCart(userId: number, variantId: number) {
    const cartId = await this.cartId(userId);
    const deleted = await this.prisma.cartItem.deleteMany({
      where: { cartId, variantId },
    });
    if (deleted.count === 0) throw new NotFoundException('Product not found in cart');

    return this.getCart(userId);
  }

  async clearCart(userId: number) {
    const cartId = await this.cartId(userId);
    await this.prisma.cartItem.deleteMany({ where: { cartId } });
    return this.getCart(userId);
  }
}
