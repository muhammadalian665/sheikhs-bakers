import {
  Body,
  Controller,
  Get,
  Param,
  ParseIntPipe,
  Patch,
  Post,
  UseGuards,
} from '@nestjs/common';
import { BranchesService } from './branches.service.js';
import {
  CreateBranchDto,
  CreateZoneDto,
  UpdateBranchDto,
  UpdateZoneDto,
} from './dto/branch.dto.js';
import { JwtAuthGuard } from '../auth/guards/jwt-auth/jwt-auth.guard.js';
import { RolesGuard } from '../auth/guards/roles/roles.guard.js';
import { BranchAccessGuard } from '../auth/guards/branch-access/branch-access.guard.js';
import { Roles } from '../auth/decorators/roles.decorator.js';
import { UserRole } from '../generated/prisma/enums.js';
import { CurrentUser, type AuthUser } from '../common/auth-user.js';

@Controller('branches')
export class BranchesController {
  constructor(private readonly branches: BranchesService) {}

  /** Public: branches, hours and delivery zones (SRS §13.2). */
  @Get()
  findActive() {
    return this.branches.findActive();
  }

  @Get('my-branch')
  @Roles(UserRole.BRANCH_STAFF, UserRole.BRANCH_MANAGER)
  @UseGuards(JwtAuthGuard, RolesGuard, BranchAccessGuard)
  findMyBranch(@CurrentUser() user: AuthUser) {
    return this.branches.findMyBranch(user.branchId!);
  }

  @Get(':id')
  findOne(@Param('id', ParseIntPipe) id: number) {
    return this.branches.findActiveOne(id);
  }
}

/** AD-02: branch and delivery-zone management (admin only). */
@Controller('admin/branches')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(UserRole.ADMIN, UserRole.SUPER_DEV)
export class AdminBranchesController {
  constructor(private readonly branches: BranchesService) {}

  @Get()
  findAll() {
    return this.branches.findAll();
  }

  @Post()
  create(@Body() data: CreateBranchDto, @CurrentUser() user: AuthUser) {
    return this.branches.create(data, user);
  }

  @Patch(':id')
  update(
    @Param('id', ParseIntPipe) id: number,
    @Body() data: UpdateBranchDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.branches.update(id, data, user);
  }

  @Post(':id/zones')
  createZone(
    @Param('id', ParseIntPipe) id: number,
    @Body() data: CreateZoneDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.branches.createZone(id, data, user);
  }

  @Patch(':id/zones/:zoneId')
  updateZone(
    @Param('id', ParseIntPipe) id: number,
    @Param('zoneId', ParseIntPipe) zoneId: number,
    @Body() data: UpdateZoneDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.branches.updateZone(id, zoneId, data, user);
  }
}
