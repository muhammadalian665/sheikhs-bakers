import { Transform, Type } from 'class-transformer';
import {
  IsBoolean,
  IsInt,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
  Min,
  ValidateIf,
} from 'class-validator';

export class ProductQueryDto {
  /** Category slug (CU-01). */
  @IsOptional()
  @Matches(/^[a-z0-9-]{1,80}$/)
  category?: string;

  /** Search text (CU-02). */
  @IsOptional()
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsString()
  @MaxLength(60)
  q?: string;

  /** Show availability and price at this branch (CU-03). */
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  branchId?: number;
}

export class BranchQueryDto {
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  branchId?: number;
}

export class UpdateBranchProductDto {
  /** ST-03 / BR-12: mark out of stock or available at this branch only. */
  @IsOptional()
  @IsBoolean()
  isAvailable?: boolean;

  /** Counted stock for ready items. */
  @IsOptional()
  @IsInt()
  @Min(0)
  stockQty?: number;

  /** Admin only (BR-07): per-branch price; null removes the override. */
  @ValidateIf((o: UpdateBranchProductDto) => o.priceOverridePaisa !== null && o.priceOverridePaisa !== undefined)
  @IsInt()
  @Min(100)
  priceOverridePaisa?: number | null;

  /** Admin only: email the owner when stock falls to this level (SY-02). */
  @IsOptional()
  @IsInt()
  @Min(0)
  lowThreshold?: number;
}
