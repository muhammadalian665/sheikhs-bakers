import {
  Body,
  Controller,
  Get,
  Headers,
  HttpCode,
  Param,
  ParseIntPipe,
  Patch,
  Post,
  Query,
  Res,
  UseGuards,
} from '@nestjs/common';
import type { Response } from 'express';
import { Throttle } from '@nestjs/throttler';
import { OrdersService } from './orders.service.js';
import {
  CancelOrderDto,
  CheckoutDto,
  IDEMPOTENCY_KEY,
  ReportQueryDto,
  StaffOrderDto,
  StaffOrdersQueryDto,
  UpdateStatusDto,
} from './dto/order.dto.js';
import { JwtAuthGuard } from '../auth/guards/jwt-auth/jwt-auth.guard.js';
import { RolesGuard } from '../auth/guards/roles/roles.guard.js';
import { BranchAccessGuard } from '../auth/guards/branch-access/branch-access.guard.js';
import { Roles } from '../auth/decorators/roles.decorator.js';
import { UserRole } from '../generated/prisma/enums.js';
import { ClientIp, CurrentUser, type AuthUser } from '../common/auth-user.js';
import { scopeBranch, STAFF_ROLES } from '../common/branch-scope.js';
import { AppError } from '../common/http-exception.filter.js';

@Controller('orders')
@UseGuards(JwtAuthGuard, RolesGuard)
export class OrdersController {
  constructor(private readonly orders: OrdersService) {}

  /**
   * Place an order from the cart (CU-07). Requires an Idempotency-Key
   * header (BR-11): repeating the request returns the same order with 200.
   */
  @Post()
  @Roles(UserRole.CUSTOMER)
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  async checkout(
    @CurrentUser() user: AuthUser,
    @Body() data: CheckoutDto,
    @Headers('idempotency-key') idempotencyKey: string | undefined,
    @ClientIp() ip: string | undefined,
    @Res({ passthrough: true }) res: Response,
  ) {
    if (!idempotencyKey || !IDEMPOTENCY_KEY.test(idempotencyKey)) {
      throw new AppError(400, 'IDEMPOTENCY_KEY_REQUIRED', 'An Idempotency-Key header (8–100 letters, digits or dashes) is required.');
    }
    const result = await this.orders.checkout(user, data, idempotencyKey, ip);
    res.status(result.replayed ? 200 : 201);
    return result.order;
  }

  @Get('me')
  @Roles(UserRole.CUSTOMER)
  findMine(@CurrentUser() user: AuthUser) {
    return this.orders.findMine(user);
  }

  /** Owner, the branch's staff, or an admin (others get 404). */
  @Get(':id')
  findOne(@CurrentUser() user: AuthUser, @Param('id', ParseIntPipe) id: number) {
    return this.orders.findOne(user, id);
  }

  @Post(':id/cancel')
  @HttpCode(200)
  cancel(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseIntPipe) id: number,
    @Body() data: CancelOrderDto,
  ) {
    return this.orders.cancel(user, id, data);
  }

  @Post(':id/reorder')
  @HttpCode(200)
  @Roles(UserRole.CUSTOMER)
  reorder(@CurrentUser() user: AuthUser, @Param('id', ParseIntPipe) id: number) {
    return this.orders.reorder(user, id);
  }
}

/** Branch order board (ST-01, ST-02). Branch comes from the account. */
@Controller('staff/orders')
@UseGuards(JwtAuthGuard, RolesGuard, BranchAccessGuard)
@Roles(...STAFF_ROLES)
export class StaffOrdersController {
  constructor(private readonly orders: OrdersService) {}

  @Get()
  findAll(@CurrentUser() user: AuthUser, @Query() query: StaffOrdersQueryDto) {
    return this.orders.findForBranch(user, query);
  }

  /**
   * ST-05: an order taken by phone, WhatsApp or at the counter. Same rules
   * as online checkout; needs an Idempotency-Key so a double tap can't
   * create two orders.
   */
  @Post()
  @Throttle({ default: { limit: 30, ttl: 60_000 } })
  async create(
    @CurrentUser() user: AuthUser,
    @Body() data: StaffOrderDto,
    @Query() query: StaffOrdersQueryDto,
    @Headers('idempotency-key') idempotencyKey: string | undefined,
    @ClientIp() ip: string | undefined,
    @Res({ passthrough: true }) res: Response,
  ) {
    if (!idempotencyKey || !IDEMPOTENCY_KEY.test(idempotencyKey)) {
      throw new AppError(400, 'IDEMPOTENCY_KEY_REQUIRED', 'An Idempotency-Key header (8–100 letters, digits or dashes) is required.');
    }
    const result = await this.orders.createStaffOrder(user, data, idempotencyKey, query.branchId, ip);
    res.status(result.replayed ? 200 : 201);
    return result.order;
  }

  @Patch(':id/status')
  updateStatus(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseIntPipe) id: number,
    @Body() data: UpdateStatusDto,
  ) {
    return this.orders.updateStatus(user, id, data);
  }
}

/** Owner dashboard (AD-04). */
@Controller('admin/reports')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(UserRole.ADMIN, UserRole.SUPER_DEV)
export class AdminReportsController {
  constructor(private readonly orders: OrdersService) {}

  @Get('summary')
  summary(@Query() query: ReportQueryDto) {
    return this.orders.summary(query);
  }
}

/**
 * Branch report for branch managers (SRS §3: "staff-level plus branch
 * reports"). The branch always comes from the manager's account; admins may
 * choose one with ?branchId=. Branch staff are refused (permission matrix).
 */
@Controller('staff/reports')
@UseGuards(JwtAuthGuard, RolesGuard, BranchAccessGuard)
@Roles(UserRole.BRANCH_MANAGER, UserRole.ADMIN, UserRole.SUPER_DEV)
export class BranchReportsController {
  constructor(private readonly orders: OrdersService) {}

  @Get('summary')
  summary(@CurrentUser() user: AuthUser, @Query() query: ReportQueryDto) {
    const branchId = scopeBranch(user, query.branchId);
    if (!branchId) {
      throw new AppError(400, 'BRANCH_REQUIRED', 'Choose a branch to see its report.');
    }
    return this.orders.summary({ date: query.date, branchId });
  }
}
