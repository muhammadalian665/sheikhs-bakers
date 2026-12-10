
import { Module } from '@nestjs/common';
import { CategoriesService } from './categories.service.js';
import {
  AdminCategoriesController,
  CategoriesController,
} from './categories.controller.js';
import { PrismaModule } from '../prisma/prisma.module.js';
import { AuthModule } from '../auth/auth.module.js';

@Module({
  imports: [PrismaModule, AuthModule],
  controllers: [CategoriesController, AdminCategoriesController],
  providers: [CategoriesService],
})
export class CategoriesModule {}
