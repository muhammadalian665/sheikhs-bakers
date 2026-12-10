import { Transform, Type } from 'class-transformer';
import {
  IsDateString,
  IsEnum,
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
import { Fulfilment, OrderStatus } from '../../generated/prisma/enums.js';

const trim = ({ value }: { value: unknown }) =>
  typeof value === 'string' ? value.trim() : value;

/** CU-07: checkout. Branch and items come from the customer's cart. */
export class CheckoutDto {
  @IsEnum(Fulfilment)
  fulfilment: Fulfilment;

  /** Required for delivery: one of the customer's saved addresses. */
  @ValidateIf((o: CheckoutDto) => o.fulfilment === Fulfilment.DELIVERY)
  @IsInt()
  @Min(1)
  addressId?: number;

  /** Omit for "as soon as possible". ISO date-time. */
  @IsOptional()
  @IsDateString()
  scheduledFor?: string;

  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(300)
  notes?: string;
}

export class UpdateStatusDto {
  /** Cancelling has its own endpoint because it needs a reason. */
  @IsIn([
    OrderStatus.PREPARING,
    OrderStatus.OUT_FOR_DELIVERY,
    OrderStatus.DELIVERED,
    OrderStatus.READY_FOR_PICKUP,
    OrderStatus.COLLECTED,
  ])
  status: OrderStatus;

  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(200)
  note?: string;
}

export class CancelOrderDto {
  /** Required for staff and admin (ST-07); optional for customers. */
  @IsOptional()
  @Transform(trim)
  @IsString()
  @MinLength(3)
  @MaxLength(300)
  reason?: string;
}

export class StaffOrdersQueryDto {
  @IsOptional()
  @IsEnum(OrderStatus)
  status?: OrderStatus;

  /** Admins only; staff always see their own branch. */
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  branchId?: number;

  /** Karachi calendar day, YYYY-MM-DD. Defaults to active orders. */
  @IsOptional()
  @Matches(/^\d{4}-\d{2}-\d{2}$/)
  date?: string;
}

export class ReportQueryDto {
  @IsOptional()
  @Matches(/^\d{4}-\d{2}-\d{2}$/)
  date?: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  branchId?: number;
}

/** BR-11: 8–100 characters, letters, digits, dashes, underscores. */
export const IDEMPOTENCY_KEY = /^[A-Za-z0-9_-]{8,100}$/;
