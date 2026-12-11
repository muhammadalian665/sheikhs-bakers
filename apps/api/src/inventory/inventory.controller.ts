import { Body, Controller, Get, Param, ParseIntPipe, Patch, Post, Put, Query, UseGuards } from '@nestjs/common';
import { JwtAuthGuard } from '../auth/guards/jwt-auth/jwt-auth.guard.js';
import { RolesGuard } from '../auth/guards/roles/roles.guard.js';
import { BranchAccessGuard } from '../auth/guards/branch-access/branch-access.guard.js';
import { Roles } from '../auth/decorators/roles.decorator.js';
import { UserRole } from '../generated/prisma/enums.js';
import { CurrentUser, type AuthUser } from '../common/auth-user.js';
import { STAFF_ROLES } from '../common/branch-scope.js';
import { InventoryService } from './inventory.service.js';
import {
  BranchQueryDto,
  CreateIngredientDto,
  RecipeDto,
  RecordMovementDto,
  ThresholdDto,
  UpdateIngredientDto,
} from './dto/inventory.dto.js';

/** AD-05: ingredients, recipes and low-stock levels (admin). */
@Controller('admin/inventory')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(UserRole.ADMIN, UserRole.SUPER_DEV)
export class AdminInventoryController {
  constructor(private readonly inventory: InventoryService) {}

  @Get('ingredients')
  list() {
    return this.inventory.listIngredients();
  }

  @Post('ingredients')
  create(@Body() data: CreateIngredientDto, @CurrentUser() user: AuthUser) {
    return this.inventory.createIngredient(data, user);
  }

  @Patch('ingredients/:id')
  update(@Param('id', ParseIntPipe) id: number, @Body() data: UpdateIngredientDto, @CurrentUser() user: AuthUser) {
    return this.inventory.updateIngredient(id, data, user);
  }

  @Put('ingredients/:id/branches/:branchId')
  threshold(
    @Param('id', ParseIntPipe) id: number,
    @Param('branchId', ParseIntPipe) branchId: number,
    @Body() data: ThresholdDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.inventory.setThreshold(branchId, id, data.lowThreshold, user);
  }

  @Get('recipes/:variantId')
  recipe(@Param('variantId', ParseIntPipe) variantId: number) {
    return this.inventory.getRecipe(variantId);
  }

  @Put('recipes/:variantId')
  setRecipe(@Param('variantId', ParseIntPipe) variantId: number, @Body() data: RecipeDto, @CurrentUser() user: AuthUser) {
    return this.inventory.setRecipe(variantId, data, user);
  }
}

/** ST-06: branch ingredient stock and history; staff see their own branch only. */
@Controller('staff/inventory')
@UseGuards(JwtAuthGuard, RolesGuard, BranchAccessGuard)
@Roles(...STAFF_ROLES)
export class StaffInventoryController {
  constructor(private readonly inventory: InventoryService) {}

  @Get()
  stock(@CurrentUser() user: AuthUser, @Query() query: BranchQueryDto) {
    return this.inventory.branchStock(user, query.branchId);
  }

  @Post('movements')
  record(@CurrentUser() user: AuthUser, @Body() data: RecordMovementDto, @Query() query: BranchQueryDto) {
    return this.inventory.recordMovement(user, data, query.branchId);
  }

  @Get('movements')
  history(@CurrentUser() user: AuthUser, @Query() query: BranchQueryDto) {
    return this.inventory.history(user, query.branchId, query.limit);
  }
}
