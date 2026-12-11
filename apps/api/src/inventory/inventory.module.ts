import { Global, Module } from '@nestjs/common';
import { PrismaModule } from '../prisma/prisma.module.js';
import { AuthModule } from '../auth/auth.module.js';
import { InventoryService } from './inventory.service.js';
import { LowStockService } from './low-stock.service.js';
import { AdminInventoryController, StaffInventoryController } from './inventory.controller.js';

/** Global so orders and products can record stock changes in their transactions. */
@Global()
@Module({
  imports: [PrismaModule, AuthModule],
  controllers: [AdminInventoryController, StaffInventoryController],
  providers: [InventoryService, LowStockService],
  exports: [InventoryService, LowStockService],
})
export class InventoryModule {}
