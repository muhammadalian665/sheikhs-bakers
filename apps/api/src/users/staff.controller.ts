import { Body, Controller, Get, HttpCode, Param, ParseIntPipe, Patch, Post, Query, UseGuards } from '@nestjs/common';
import { JwtAuthGuard } from '../auth/guards/jwt-auth/jwt-auth.guard.js';
import { RolesGuard } from '../auth/guards/roles/roles.guard.js';
import { Roles } from '../auth/decorators/roles.decorator.js';
import { UserRole } from '../generated/prisma/enums.js';
import { ClientIp, CurrentUser, type AuthUser } from '../common/auth-user.js';
import { StaffService } from './staff.service.js';
import { CreateStaffDto, StaffQueryDto, UpdateStaffDto } from './dto/staff.dto.js';

/** AD-03: staff accounts and roles (admin only). */
@Controller('admin/users')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(UserRole.ADMIN, UserRole.SUPER_DEV)
export class StaffController {
  constructor(private readonly staff: StaffService) {}

  @Get()
  list(@Query() query: StaffQueryDto) {
    return this.staff.list(query);
  }

  @Post()
  create(@Body() data: CreateStaffDto, @CurrentUser() user: AuthUser, @ClientIp() ip?: string) {
    return this.staff.create(data, user, ip);
  }

  @Patch(':id')
  update(
    @Param('id', ParseIntPipe) id: number,
    @Body() data: UpdateStaffDto,
    @CurrentUser() user: AuthUser,
    @ClientIp() ip?: string,
  ) {
    return this.staff.update(id, data, user, ip);
  }

  @Post(':id/reset-password')
  @HttpCode(200)
  sendReset(@Param('id', ParseIntPipe) id: number, @CurrentUser() user: AuthUser, @ClientIp() ip?: string) {
    return this.staff.sendPasswordReset(id, user, ip);
  }
}
