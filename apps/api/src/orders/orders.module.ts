import { Module } from '@nestjs/common';
import { PrismaModule } from '../prisma/prisma.module.js';
import { AuthModule } from '../auth/auth.module.js';
import { CartModule } from '../cart/cart.module.js';
import { OrdersService } from './orders.service.js';
import {
  AdminReportsController,
  BranchReportsController,
  OrdersController,
  StaffOrdersController,
} from './orders.controller.js';

@Module({
  imports: [PrismaModule, AuthModule, CartModule],
  controllers: [OrdersController, StaffOrdersController, AdminReportsController, BranchReportsController],
  providers: [OrdersService],
})
export class OrdersModule {}
