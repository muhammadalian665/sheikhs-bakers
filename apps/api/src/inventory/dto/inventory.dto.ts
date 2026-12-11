import { Transform, Type } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsBoolean,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
  MinLength,
  ValidateNested,
} from 'class-validator';
import { IngredientUnit } from '../../generated/prisma/enums.js';

const trim = ({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value);

/** Up to 10 tonnes / 10,000 litres / 10 million pieces in base units. */
const MAX_QTY = 10_000_000;

export class CreateIngredientDto {
  @Transform(trim)
  @IsString()
  @MinLength(2)
  @MaxLength(60)
  name: string;

  @IsIn(Object.values(IngredientUnit))
  unit: IngredientUnit;
}

export class UpdateIngredientDto {
  @IsOptional()
  @Transform(trim)
  @IsString()
  @MinLength(2)
  @MaxLength(60)
  name?: string;

  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}

export class ThresholdDto {
  @IsInt()
  @Min(0)
  @Max(MAX_QTY)
  lowThreshold: number;
}

export class RecipeItemDto {
  @IsInt()
  @Min(1)
  ingredientId: number;

  /** Grams, millilitres or pieces used by ONE unit of the size. */
  @IsInt()
  @Min(1)
  @Max(1_000_000)
  qtyPerUnit: number;
}

export class RecipeDto {
  @IsArray()
  @ArrayMaxSize(30)
  @ValidateNested({ each: true })
  @Type(() => RecipeItemDto)
  items: RecipeItemDto[];
}

export const MOVEMENT_KINDS = ['RECEIVED', 'USED', 'WASTED', 'COUNTED'] as const;

/** ST-06: what staff record. COUNTED sets the real amount after a count. */
export class RecordMovementDto {
  @IsInt()
  @Min(1)
  ingredientId: number;

  @IsIn(MOVEMENT_KINDS)
  kind: (typeof MOVEMENT_KINDS)[number];

  @IsInt()
  @Min(0)
  @Max(MAX_QTY)
  qty: number;

  /** Required for WASTED (ST-06: "with reason"). */
  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(200)
  note?: string;
}

export class BranchQueryDto {
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  branchId?: number;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(200)
  limit?: number;
}
