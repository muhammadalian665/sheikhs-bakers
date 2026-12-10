import { Transform } from 'class-transformer';
import {
  IsOptional,
  IsString,
  Matches,
  MaxLength,
  MinLength,
} from 'class-validator';
import { normalizePhone, PK_PHONE } from './signup.dto.js';

export class UpdateProfileDto {
  @IsOptional()
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsString()
  @MinLength(2)
  @MaxLength(80)
  name?: string;

  @IsOptional()
  @Transform(normalizePhone)
  @IsString()
  @Matches(PK_PHONE, {
    message: 'phone must be a Pakistani mobile number, e.g. 03001234567',
  })
  phone?: string;
}
