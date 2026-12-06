
import {
  Injectable,
  NotFoundException,
  BadRequestException,
} from '@nestjs/common';

import { PrismaService } from '../prisma/prisma.service.js';
import { CreateAddressDto } from './dto/create-address.dto.js';
import { UpdateAddressDto } from './dto/update-address.dto.js';

@Injectable()
export class AddressesService {
  constructor(private readonly prisma: PrismaService) {}

  async create(userId: number, createAddressDto: CreateAddressDto) {
    return this.prisma.$transaction(async (tx) => {
      const existingAddresses = await tx.address.findMany({
        where: { userId },
        orderBy: { createdAt: 'asc' },
      });

      if (existingAddresses.length >= 10) {
        throw new BadRequestException(
          'You cannot save more than 10 addresses.',
        );
      }

      const shouldBeDefault =
        createAddressDto.isDefault === true ||
        existingAddresses.length === 0;

      if (shouldBeDefault) {
        await tx.address.updateMany({
          where: { userId },
          data: { isDefault: false },
        });
      }

      return tx.address.create({
        data: {
          userId,
          label: createAddressDto.label,
          line1: createAddressDto.line1,
          area: createAddressDto.area,
          city: createAddressDto.city,
          lat: createAddressDto.lat,
          lng: createAddressDto.lng,
          isDefault: shouldBeDefault,
        },
      });
    });
  }

  async findAll(userId: number) {
    return this.prisma.address.findMany({
      where: { userId },
      orderBy: [
        { isDefault: 'desc' },
        { createdAt: 'desc' },
      ],
    });
  }

  async update(
    userId: number,
    id: number,
    updateAddressDto: UpdateAddressDto,
  ) {
    return this.prisma.$transaction(async (tx) => {
      const address = await tx.address.findFirst({
        where: { id, userId },
      });

      if (!address) {
        throw new NotFoundException('Address not found.');
      }

      if (updateAddressDto.isDefault === true) {
        await tx.address.updateMany({
          where: { userId },
          data: { isDefault: false },
        });

        return tx.address.update({
          where: { id },
          data: {
            ...updateAddressDto,
            isDefault: true,
          },
        });
      }

      if (
        updateAddressDto.isDefault === false &&
        address.isDefault
      ) {
        const nextDefaultAddress = await tx.address.findFirst({
          where: {
            userId,
            id: { not: id },
          },
          orderBy: { createdAt: 'asc' },
        });

        if (!nextDefaultAddress) {
          throw new BadRequestException(
            'At least one default address must be maintained.',
          );
        }

        const updatedAddress = await tx.address.update({
          where: { id },
          data: updateAddressDto,
        });

        await tx.address.update({
          where: { id: nextDefaultAddress.id },
          data: { isDefault: true },
        });

        return updatedAddress;
      }

      return tx.address.update({
        where: { id },
        data: updateAddressDto,
      });
    });
  }

  async remove(userId: number, id: number) {
    return this.prisma.$transaction(async (tx) => {
      const address = await tx.address.findFirst({
        where: { id, userId },
      });

      if (!address) {
        throw new NotFoundException('Address not found.');
      }

      await tx.address.delete({
        where: { id },
      });

      if (address.isDefault) {
        const nextAddress = await tx.address.findFirst({
          where: { userId },
          orderBy: { createdAt: 'asc' },
        });

        if (nextAddress) {
          await tx.address.update({
            where: { id: nextAddress.id },
            data: { isDefault: true },
          });
        }
      }

      return {
        message: 'Address deleted successfully.',
      };
    });
  }
}
