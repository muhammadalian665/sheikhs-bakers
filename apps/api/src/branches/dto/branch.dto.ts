import { PartialType } from '@nestjs/mapped-types';
import { Transform } from 'class-transformer';
import {
  IsBoolean,
  IsInt,
  IsOptional,
  IsString,
  Matches,
  Max,
  MaxLength,
  Min,
  MinLength,
} from 'class-validator';

const trim = ({ value }: { value: unknown }) =>
  typeof value === 'string' ? value.trim() : value;
const HH_MM = /^([01]\d|2[0-3]):[0-5]\d$/;

export class CreateBranchDto {
  @Transform(trim)
  @IsString()
  @MinLength(2)
  @MaxLength(80)
  name: string;

  @Transform(trim)
  @IsString()
  @MinLength(5)
  @MaxLength(200)
  address: string;

  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(20)
  phone?: string;

  @IsOptional()
  @Matches(HH_MM, { message: 'opensAt must be HH:MM (24-hour)' })
  opensAt?: string;

  @IsOptional()
  @Matches(HH_MM, { message: 'closesAt must be HH:MM (24-hour)' })
  closesAt?: string;
}

export class UpdateBranchDto extends PartialType(CreateBranchDto) {
  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}

export class CreateZoneDto {
  /** Area name. A delivery address matches when its `area` equals this. */
  @Transform(trim)
  @IsString()
  @MinLength(2)
  @MaxLength(80)
  name: string;

  @IsInt()
  @Min(0)
  @Max(10_000_00)
  feePaisa: number;

  @IsOptional()
  @IsInt()
  @Min(0)
  minOrderPaisa?: number;

  @IsOptional()
  @IsInt()
  @Min(5)
  @Max(600)
  estMinutes?: number;
}

export class UpdateZoneDto extends PartialType(CreateZoneDto) {
  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}
