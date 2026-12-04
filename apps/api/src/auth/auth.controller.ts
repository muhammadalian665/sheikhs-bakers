
import {
  Controller,
  Post,
  Body,
  Get,
  UseGuards,
  Req,
} from '@nestjs/common';

import { BranchAccessGuard } from './guards/branch-access/branch-access.guard.js';
import { RolesGuard } from './guards/roles/roles.guard.js';
import { Roles } from './decorators/roles.decorator.js';
import { UserRole } from '../generated/prisma/enums.js';
import { AuthService } from './auth.service.js';
import { SignupDto } from './dto/signup.dto.js';
import { LoginDto } from './dto/login.dto.js';
import { JwtAuthGuard } from './guards/jwt-auth/jwt-auth.guard.js';

@Controller('auth')
export class AuthController {
  constructor(private readonly authService: AuthService) {}

  @Post('signup')
  signup(@Body() data: SignupDto) {
    return this.authService.signup(data);
  }

  @Post('login')
  login(@Body() data: LoginDto) {
    return this.authService.login(data);
  }

  @Get('profile')
  @UseGuards(JwtAuthGuard)
  getProfile(@Req() request: any) {
    return {
      message: 'Profile accessed successfully',
      user: request.user,
    };
  }

  @Get('admin-only')
  @Roles(UserRole.ADMIN)
  @UseGuards(JwtAuthGuard, RolesGuard)
  adminOnly() {
    return {
      message: 'Welcome Admin! You have permission to access this resource.',
    };
  }

  @Get('branch-access')
  @UseGuards(JwtAuthGuard, BranchAccessGuard)
  branchAccess(@Req() request: any) {
    return {
      message: 'Branch access granted',
      user: request.user,
    };
  }
}
