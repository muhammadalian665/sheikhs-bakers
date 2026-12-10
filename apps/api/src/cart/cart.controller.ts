import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseIntPipe,
  Patch,
  Post,
  Put,
  UseGuards,
} from '@nestjs/common';
import { CartService } from './cart.service.js';
import { AddToCartDto, SetCartBranchDto, UpdateCartItemDto } from './dto/cart.dto.js';
import { JwtAuthGuard } from '../auth/guards/jwt-auth/jwt-auth.guard.js';
import { RolesGuard } from '../auth/guards/roles/roles.guard.js';
import { Roles } from '../auth/decorators/roles.decorator.js';
import { UserRole } from '../generated/prisma/enums.js';
import { CurrentUser, type AuthUser } from '../common/auth-user.js';

@Controller('cart')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(UserRole.CUSTOMER)
export class CartController {
  constructor(private readonly cartService: CartService) {}

  @Get()
  getCart(@CurrentUser() user: AuthUser) {
    return this.cartService.getCart(user.sub);
  }

  @Put('branch')
  setBranch(@CurrentUser() user: AuthUser, @Body() data: SetCartBranchDto) {
    return this.cartService.setBranch(user.sub, data.branchId);
  }

  @Post('items')
  addToCart(@CurrentUser() user: AuthUser, @Body() data: AddToCartDto) {
    return this.cartService.addToCart(user.sub, data.variantId, data.quantity);
  }

  @Patch('items/:variantId')
  updateQuantity(
    @CurrentUser() user: AuthUser,
    @Param('variantId', ParseIntPipe) variantId: number,
    @Body() data: UpdateCartItemDto,
  ) {
    return this.cartService.updateQuantity(user.sub, variantId, data.quantity);
  }

  @Delete('items/:variantId')
  removeFromCart(
    @CurrentUser() user: AuthUser,
    @Param('variantId', ParseIntPipe) variantId: number,
  ) {
    return this.cartService.removeFromCart(user.sub, variantId);
  }

  @Delete()
  clearCart(@CurrentUser() user: AuthUser) {
    return this.cartService.clearCart(user.sub);
  }
}
