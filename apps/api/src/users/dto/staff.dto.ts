import { Transform, Type } from 'class-transformer';
import {
  IsBoolean,
  IsEmail,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
  Min,
  MinLength,
  ValidateIf,
} from 'class-validator';
import { normalizePhone, PK_PHONE } from '../../auth/dto/signup.dto.js';

/** Roles the admin can give (SUPER_DEV is set up by the developer only). */
export const ASSIGNABLE_ROLES = ['BRANCH_STAFF', 'BRANCH_MANAGER', 'ADMIN'] as const;
export type AssignableRole = (typeof ASSIGNABLE_ROLES)[number];

const trim = ({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value);

export class CreateStaffDto {
  @Transform(trim)
  @IsString()
  @MinLength(2)
  @MaxLength(80)
  name: string;

  @Transform(({ value }) => (typeof value === 'string' ? value.trim().toLowerCase() : value))
  @IsEmail()
  @MaxLength(120)
  email: string;

  @IsOptional()
  @Transform(normalizePhone)
  @IsString()
  @Matches(PK_PHONE, { message: 'phone must be a Pakistani mobile number, e.g. 03001234567' })
  phone?: string;

  @IsIn(ASSIGNABLE_ROLES)
  role: AssignableRole;

  /** Required for branch staff and managers; not used for admins. */
  @ValidateIf((o: CreateStaffDto) => o.role !== 'ADMIN')
  @IsInt()
  @Min(1)
  branchId?: number;
}

export class UpdateStaffDto {
  @IsOptional()
  @Transform(trim)
  @IsString()
  @MinLength(2)
  @MaxLength(80)
  name?: string;

  @IsOptional()
  @IsIn(ASSIGNABLE_ROLES)
  role?: AssignableRole;

  @IsOptional()
  @IsInt()
  @Min(1)
  branchId?: number;

  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}

export class StaffQueryDto {
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  branchId?: number;
}
