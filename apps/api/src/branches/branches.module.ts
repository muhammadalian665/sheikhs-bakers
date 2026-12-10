import { Module } from '@nestjs/common';
import { PrismaModule } from '../prisma/prisma.module.js';
import { AuthModule } from '../auth/auth.module.js';
import { BranchesService } from './branches.service.js';
import {
  AdminBranchesController,
  BranchesController,
} from './branches.controller.js';

@Module({
  imports: [PrismaModule, AuthModule],
  controllers: [BranchesController, AdminBranchesController],
  providers: [BranchesService],
})
export class BranchesModule {}
