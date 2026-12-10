import { OmitType, PartialType } from '@nestjs/mapped-types';
import { IsBoolean, IsOptional } from 'class-validator';
import { CreateProductDto, VariantDto } from './create-product.dto.js';

/** Sizes are managed through the variant endpoints, not here. */
export class UpdateProductDto extends PartialType(
  OmitType(CreateProductDto, ['variants'] as const),
) {
  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}

export class UpdateVariantDto extends PartialType(VariantDto) {
  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}
