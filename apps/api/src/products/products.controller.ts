import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseIntPipe,
  Patch,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { ProductsService } from './products.service.js';
import { CreateProductDto, VariantDto } from './dto/create-product.dto.js';
import { UpdateProductDto, UpdateVariantDto } from './dto/update-product.dto.js';
import {
  BranchQueryDto,
  ProductQueryDto,
  UpdateBranchProductDto,
} from './dto/product-query.dto.js';
import { JwtAuthGuard } from '../auth/guards/jwt-auth/jwt-auth.guard.js';
import { RolesGuard } from '../auth/guards/roles/roles.guard.js';
import { BranchAccessGuard } from '../auth/guards/branch-access/branch-access.guard.js';
import { Roles } from '../auth/decorators/roles.decorator.js';
import { UserRole } from '../generated/prisma/enums.js';
import { CurrentUser, type AuthUser } from '../common/auth-user.js';
import { STAFF_ROLES } from '../common/branch-scope.js';

@Controller('products')
export class ProductsController {
  constructor(private readonly productsService: ProductsService) {}

  /** Public menu: ?category=slug&q=search&branchId=1 */
  @Get()
  findAll(@Query() query: ProductQueryDto) {
    return this.productsService.findPublic(query);
  }

  /** Public product page by id or slug: ?branchId=1 */
  @Get(':idOrSlug')
  findOne(@Param('idOrSlug') idOrSlug: string, @Query() query: BranchQueryDto) {
    return this.productsService.findPublicOne(idOrSlug, query.branchId);
  }

  @Post()
  @Roles(UserRole.ADMIN, UserRole.SUPER_DEV)
  @UseGuards(JwtAuthGuard, RolesGuard)
  create(@Body() data: CreateProductDto, @CurrentUser() user: AuthUser) {
    return this.productsService.create(data, user);
  }

  @Patch(':id')
  @Roles(UserRole.ADMIN, UserRole.SUPER_DEV)
  @UseGuards(JwtAuthGuard, RolesGuard)
  update(
    @Param('id', ParseIntPipe) id: number,
    @Body() data: UpdateProductDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.productsService.update(id, data, user);
  }

  /** Deactivates the product (BR-06: no hard deletes). */
  @Delete(':id')
  @Roles(UserRole.ADMIN, UserRole.SUPER_DEV)
  @UseGuards(JwtAuthGuard, RolesGuard)
  remove(@Param('id', ParseIntPipe) id: number, @CurrentUser() user: AuthUser) {
    return this.productsService.remove(id, user);
  }

  @Post(':id/variants')
  @Roles(UserRole.ADMIN, UserRole.SUPER_DEV)
  @UseGuards(JwtAuthGuard, RolesGuard)
  addVariant(
    @Param('id', ParseIntPipe) id: number,
    @Body() data: VariantDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.productsService.addVariant(id, data, user);
  }

  @Patch(':id/variants/:variantId')
  @Roles(UserRole.ADMIN, UserRole.SUPER_DEV)
  @UseGuards(JwtAuthGuard, RolesGuard)
  updateVariant(
    @Param('id', ParseIntPipe) id: number,
    @Param('variantId', ParseIntPipe) variantId: number,
    @Body() data: UpdateVariantDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.productsService.updateVariant(id, variantId, data, user);
  }
}

@Controller('admin/products')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(UserRole.ADMIN, UserRole.SUPER_DEV)
export class AdminProductsController {
  constructor(private readonly productsService: ProductsService) {}

  /** Includes deactivated products and sizes. */
  @Get()
  findAll() {
    return this.productsService.findAllAdmin();
  }

  @Get(':id')
  findOne(@Param('id', ParseIntPipe) id: number) {
    return this.productsService.findOneAdminDetail(id);
  }
}

/**
 * ST-03: staff see and switch availability and stock for their own branch
 * only; admins pass ?branchId=.
 */
@Controller('staff/products')
@UseGuards(JwtAuthGuard, RolesGuard, BranchAccessGuard)
@Roles(...STAFF_ROLES)
export class StaffProductsController {
  constructor(private readonly productsService: ProductsService) {}

  @Get()
  findAll(@CurrentUser() user: AuthUser, @Query() query: BranchQueryDto) {
    return this.productsService.findBranchStock(user, query.branchId);
  }

  @Patch(':variantId')
  update(
    @CurrentUser() user: AuthUser,
    @Param('variantId', ParseIntPipe) variantId: number,
    @Body() data: UpdateBranchProductDto,
    @Query() query: BranchQueryDto,
  ) {
    return this.productsService.updateBranchProduct(user, variantId, data, query.branchId);
  }
}
