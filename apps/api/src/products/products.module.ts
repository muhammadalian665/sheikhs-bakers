
import { Module } from '@nestjs/common';
import { ProductsService } from './products.service.js';
import {
  AdminProductsController,
  ProductsController,
  StaffProductsController,
} from './products.controller.js';
import { PrismaModule } from '../prisma/prisma.module.js';
import { AuthModule } from '../auth/auth.module.js';

@Module({
  imports: [PrismaModule, AuthModule],
  controllers: [ProductsController, AdminProductsController, StaffProductsController],
  providers: [ProductsService],
})
export class ProductsModule {}
