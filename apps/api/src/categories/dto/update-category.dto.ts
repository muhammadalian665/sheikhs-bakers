import { PartialType } from '@nestjs/mapped-types';
import { IsBoolean, IsOptional } from 'class-validator';
import { CreateCategoryDto } from './create-category.dto.js';

export class UpdateCategoryDto extends PartialType(CreateCategoryDto) {
  /** Set to true to re-activate a deactivated category. */
  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}
