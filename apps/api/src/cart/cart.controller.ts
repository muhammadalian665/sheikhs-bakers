
import {
  Controller,
  Get,
  Post,
  Body,
  UseGuards,
  Req,
  Patch,
  Param,
  ParseIntPipe,
  Delete,
} from '@nestjs/common';

import { CartService } from './cart.service.js';

import { JwtAuthGuard } from '../auth/guards/jwt-auth/jwt-auth.guard.js';
import { RolesGuard } from '../auth/guards/roles/roles.guard.js';
import { Roles } from '../auth/decorators/roles.decorator.js';
import { UserRole } from '../generated/prisma/enums.js';

import { IsInt, Min, Max } from 'class-validator';

class AddToCartDto {
  @IsInt()
  @Min(1)
  productId: number;

  @IsInt()
  @Min(1)
  @Max(20)
  quantity: number;
}

class UpdateCartItemDto {
  @IsInt()
  @Min(1)
  @Max(20)
  quantity: number;
}

@Controller('cart')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(UserRole.CUSTOMER)
export class CartController {
  constructor(private readonly cartService: CartService) {}

  @Get()
  getCart(@Req() request: any) {
    return this.cartService.getCart(request.user.sub);
  }

  @Post('items')
  addToCart(
    @Req() request: any,
    @Body() addToCartDto: AddToCartDto,
  ) {
    return this.cartService.addToCart(
      request.user.sub,
      addToCartDto.productId,
      addToCartDto.quantity,
    );
  }

  @Patch('items/:productId')
  updateQuantity(
    @Req() request: any,
    @Param('productId', ParseIntPipe) productId: number,
    @Body() updateCartItemDto: UpdateCartItemDto,
  ) {
    return this.cartService.updateQuantity(
      request.user.sub,
      productId,
      updateCartItemDto.quantity,
    );
  }

  @Delete('items/:productId')
  removeFromCart(
    @Req() request: any,
    @Param('productId', ParseIntPipe) productId: number,
  ) {
    return this.cartService.removeFromCart(
      request.user.sub,
      productId,
    );
  }

  @Delete()
  clearCart(@Req() request: any) {
    return this.cartService.clearCart(request.user.sub);
  }
}
