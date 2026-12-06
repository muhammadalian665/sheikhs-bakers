
import { Module } from '@nestjs/common';

import { AddressesService } from './addresses.service.js';
import { AddressesController } from './addresses.controller.js';
import { PrismaModule } from '../prisma/prisma.module.js';
import { AuthModule } from '../auth/auth.module.js';

@Module({
  imports: [PrismaModule, AuthModule],
  controllers: [AddressesController],
  providers: [AddressesService],
})
export class AddressesModule {}
