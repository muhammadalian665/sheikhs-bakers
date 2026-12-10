import { Transform } from 'class-transformer';
import {
  IsEmail,
  IsString,
  Matches,
  MaxLength,
  MinLength,
} from 'class-validator';

const trim = ({ value }: { value: unknown }) =>
  typeof value === 'string' ? value.trim() : value;

/**
 * Pakistani mobile number: 03XXXXXXXXX or +923XXXXXXXXX.
 * Spaces and dashes are removed before validation.
 */
export const PK_PHONE = /^(\+92|0)3\d{9}$/;
export const normalizePhone = ({ value }: { value: unknown }) =>
  typeof value === 'string' ? value.replace(/[\s-]/g, '') : value;

/** CU-04: sign up with name, phone, email and password. */
export class SignupDto {
  @Transform(trim)
  @IsString()
  @MinLength(2)
  @MaxLength(80)
  name: string;

  @Transform(({ value }) =>
    typeof value === 'string' ? value.trim().toLowerCase() : value,
  )
  @IsEmail()
  @MaxLength(120)
  email: string;

  /** bcrypt only uses the first 72 bytes, so longer passwords are rejected. */
  @IsString()
  @MinLength(8)
  @MaxLength(72)
  password: string;

  @Transform(normalizePhone)
  @IsString()
  @Matches(PK_PHONE, {
    message: 'phone must be a Pakistani mobile number, e.g. 03001234567',
  })
  phone: string;
}
