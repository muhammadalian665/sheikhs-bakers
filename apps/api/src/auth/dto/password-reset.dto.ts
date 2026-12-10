import { Transform } from 'class-transformer';
import { IsEmail, IsString, Matches, MaxLength, MinLength } from 'class-validator';

export class ForgotPasswordDto {
  @Transform(({ value }) => (typeof value === 'string' ? value.trim().toLowerCase() : value))
  @IsEmail()
  @MaxLength(120)
  email: string;
}

export class ResetPasswordDto {
  /** The secret from the emailed link (32 random bytes, base64url). */
  @IsString()
  @Matches(/^[A-Za-z0-9_-]{43}$/, { message: 'This reset link is not valid.' })
  token: string;

  @IsString()
  @MinLength(8)
  @MaxLength(72)
  password: string;
}
