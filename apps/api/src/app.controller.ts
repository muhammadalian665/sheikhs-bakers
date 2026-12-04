
import {
  Controller,
  Get,
  UseGuards,
  Req,
} from '@nestjs/common';

import { AppService } from './app.service.js';
import { PrismaService } from './prisma/prisma.service.js';

import { JwtAuthGuard } from './auth/guards/jwt-auth/jwt-auth.guard.js';
import { BranchAccessGuard } from './auth/guards/branch-access/branch-access.guard.js';
import { RolesGuard } from './auth/guards/roles/roles.guard.js';

import { Roles } from './auth/decorators/roles.decorator.js';
import { UserRole } from './generated/prisma/enums.js';

@Controller()
export class AppController {
  constructor(
    private readonly appService: AppService,
    private readonly prisma: PrismaService,
  ) {}

  @Get()
  getHello(): string {
    return this.appService.getHello();
  }

  @Get('branches')
  async getBranches() {
    return this.prisma.branch.findMany({
      orderBy: {
        id: 'asc',
      },
    });
  }

  @Get('branches/my-branch')
  @Roles(UserRole.BRANCH_STAFF, UserRole.BRANCH_MANAGER)
  @UseGuards(JwtAuthGuard, RolesGuard, BranchAccessGuard)
  async getMyBranch(@Req() request: any) {
    return this.prisma.branch.findUnique({
      where: {
        id: request.user.branchId,
      },
    });
  }
}
