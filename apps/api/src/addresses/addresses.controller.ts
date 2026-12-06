import {
  Controller,
  Get,
  Post,
  Body,
  Patch,
  Param,
  Delete,
  UseGuards,
  Req,
  ParseIntPipe,
} from '@nestjs/common';

import { AddressesService } from './addresses.service.js';
import { CreateAddressDto } from './dto/create-address.dto.js';
import { UpdateAddressDto } from './dto/update-address.dto.js';

import { JwtAuthGuard } from '../auth/guards/jwt-auth/jwt-auth.guard.js';
import { RolesGuard } from '../auth/guards/roles/roles.guard.js';
import { Roles } from '../auth/decorators/roles.decorator.js';
import { UserRole } from '../generated/prisma/enums.js';

@Controller('me/addresses')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(UserRole.CUSTOMER)
export class AddressesController {
  constructor(private readonly addressesService: AddressesService) {}

  @Post()
  create(@Req() request: any, @Body() createAddressDto: CreateAddressDto) {
    return this.addressesService.create(
      request.user.sub,
      createAddressDto,
    );
  }

  @Get()
  findAll(@Req() request: any) {
    return this.addressesService.findAll(request.user.sub);
  }

  @Patch(':id')
  update(
    @Req() request: any,
    @Param('id', ParseIntPipe) id: number,
    @Body() updateAddressDto: UpdateAddressDto,
  ) {
    return this.addressesService.update(
      request.user.sub,
      id,
      updateAddressDto,
    );
  }

  @Delete(':id')
  remove(
    @Req() request: any,
    @Param('id', ParseIntPipe) id: number,
  ) {
    return this.addressesService.remove(request.user.sub, id);
  }
}