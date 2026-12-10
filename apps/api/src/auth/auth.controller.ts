import { Body, Controller, Get, HttpCode, Patch, Post, UseGuards } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { AuthService } from './auth.service.js';
import { SignupDto } from './dto/signup.dto.js';
import { LoginDto } from './dto/login.dto.js';
import { UpdateProfileDto } from './dto/update-profile.dto.js';
import { ForgotPasswordDto, ResetPasswordDto } from './dto/password-reset.dto.js';
import { JwtAuthGuard } from './guards/jwt-auth/jwt-auth.guard.js';
import { ClientIp, CurrentUser, type AuthUser } from '../common/auth-user.js';

@Controller('auth')
export class AuthController {
  constructor(private readonly authService: AuthService) {}

  /** SRS §13.2 name. */
  @Post('register')
  @Throttle({ default: { limit: 3, ttl: 60_000 } })
  register(@Body() data: SignupDto) {
    return this.authService.signup(data);
  }

  /** Kept for existing clients; same as /auth/register. */
  @Post('signup')
  @Throttle({ default: { limit: 3, ttl: 60_000 } })
  signup(@Body() data: SignupDto) {
    return this.authService.signup(data);
  }

  @Post('login')
  @HttpCode(200)
  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  login(@Body() data: LoginDto, @ClientIp() ip?: string) {
    return this.authService.login(data, ip);
  }

  /** SRS §16.3: reset requests limited to 3 a minute. */
  @Post('forgot-password')
  @HttpCode(200)
  @Throttle({ default: { limit: 3, ttl: 60_000 } })
  forgotPassword(@Body() data: ForgotPasswordDto, @ClientIp() ip?: string) {
    return this.authService.forgotPassword(data.email, ip);
  }

  @Post('reset-password')
  @HttpCode(200)
  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  resetPassword(@Body() data: ResetPasswordDto, @ClientIp() ip?: string) {
    return this.authService.resetPassword(data.token, data.password, ip);
  }

  @Get('profile')
  @UseGuards(JwtAuthGuard)
  getProfile(@CurrentUser() user: AuthUser) {
    return this.authService.getProfile(user.sub);
  }

  @Patch('profile')
  @UseGuards(JwtAuthGuard)
  updateProfile(@CurrentUser() user: AuthUser, @Body() data: UpdateProfileDto) {
    return this.authService.updateProfile(user.sub, data);
  }
}
