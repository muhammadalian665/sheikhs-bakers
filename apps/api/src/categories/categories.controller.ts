import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseIntPipe,
  Patch,
  Post,
  UseGuards,
} from '@nestjs/common';
import { CategoriesService } from './categories.service.js';
import { CreateCategoryDto } from './dto/create-category.dto.js';
import { UpdateCategoryDto } from './dto/update-category.dto.js';
import { JwtAuthGuard } from '../auth/guards/jwt-auth/jwt-auth.guard.js';
import { RolesGuard } from '../auth/guards/roles/roles.guard.js';
import { Roles } from '../auth/decorators/roles.decorator.js';
import { UserRole } from '../generated/prisma/enums.js';
import { CurrentUser, type AuthUser } from '../common/auth-user.js';

@Controller('categories')
export class CategoriesController {
  constructor(private readonly categoriesService: CategoriesService) {}

  @Post()
  @Roles(UserRole.ADMIN, UserRole.SUPER_DEV)
  @UseGuards(JwtAuthGuard, RolesGuard)
  create(@Body() data: CreateCategoryDto, @CurrentUser() user: AuthUser) {
    return this.categoriesService.create(data, user);
  }

  @Get()
  findAll() {
    return this.categoriesService.findActive();
  }

  @Get(':id')
  findOne(@Param('id', ParseIntPipe) id: number) {
    return this.categoriesService.findOne(id);
  }

  @Patch(':id')
  @Roles(UserRole.ADMIN, UserRole.SUPER_DEV)
  @UseGuards(JwtAuthGuard, RolesGuard)
  update(
    @Param('id', ParseIntPipe) id: number,
    @Body() data: UpdateCategoryDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.categoriesService.update(id, data, user);
  }

  /** Deactivates the category (BR-06: no hard deletes). */
  @Delete(':id')
  @Roles(UserRole.ADMIN, UserRole.SUPER_DEV)
  @UseGuards(JwtAuthGuard, RolesGuard)
  remove(@Param('id', ParseIntPipe) id: number, @CurrentUser() user: AuthUser) {
    return this.categoriesService.remove(id, user);
  }
}

@Controller('admin/categories')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(UserRole.ADMIN, UserRole.SUPER_DEV)
export class AdminCategoriesController {
  constructor(private readonly categoriesService: CategoriesService) {}

  /** Includes deactivated categories and product counts. */
  @Get()
  findAll() {
    return this.categoriesService.findAll();
  }
}
