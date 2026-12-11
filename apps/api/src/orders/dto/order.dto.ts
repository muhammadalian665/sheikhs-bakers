import { Transform, Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsEmail,
  IsDateString,
  IsEnum,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
  Min,
  Max,
  MinLength,
  ValidateIf,
  ValidateNested,
} from 'class-validator';
import { Fulfilment, OrderSource, OrderStatus } from '../../generated/prisma/enums.js';
import { PK_PHONE } from '../../auth/dto/signup.dto.js';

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


// ───────── ST-05: orders taken by phone, WhatsApp or at the counter ─────────

export class StaffOrderItemDto {
  @IsInt()
  @Min(1)
  variantId: number;

  @IsInt()
  @Min(1)
  @Max(50)
  quantity: number;
}

export class StaffAddressDto {
  @Transform(trim)
  @IsString()
  @MinLength(5)
  @MaxLength(200)
  line1: string;

  /** Must match one of the branch's delivery areas (BR-09). */
  @Transform(trim)
  @IsString()
  @MinLength(2)
  @MaxLength(80)
  area: string;
}

export class StaffOrderDto {
  @IsIn([OrderSource.PHONE, OrderSource.WHATSAPP, OrderSource.WALK_IN])
  source: OrderSource;

  @Transform(trim)
  @IsString()
  @MinLength(2)
  @MaxLength(80)
  customerName: string;

  /** Needed so the kitchen or rider can call back; optional at the counter. */
  @ValidateIf((o: StaffOrderDto) => o.source !== OrderSource.WALK_IN || (o.customerPhone ?? '') !== '')
  @Transform(({ value }: { value: unknown }) => (typeof value === 'string' ? value.replace(/[\s-]/g, '') : value))
  @Matches(PK_PHONE, { message: 'Enter a Pakistani mobile number, e.g. 03001234567' })
  customerPhone?: string;

  /** Optional: sends the order confirmation by email. */
  @IsOptional()
  @Transform(trim)
  @IsEmail()
  @MaxLength(120)
  customerEmail?: string;

  @IsEnum(Fulfilment)
  fulfilment: Fulfilment;

  @ValidateIf((o: StaffOrderDto) => o.fulfilment === Fulfilment.DELIVERY)
  @ValidateNested()
  @Type(() => StaffAddressDto)
  address?: StaffAddressDto;

  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(30)
  @ValidateNested({ each: true })
  @Type(() => StaffOrderItemDto)
  items: StaffOrderItemDto[];

  @IsOptional()
  @IsDateString()
  scheduledFor?: string;

  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(300)
  notes?: string;
}
