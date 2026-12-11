import { Type } from 'class-transformer';
import { IsIn, IsInt, IsOptional, Matches, Min } from 'class-validator';

export const EXPORT_TYPES = ['orders', 'sales', 'items'] as const;

/** Date range and branch, shared by the export and the printable report. */
export class RangeQueryDto {
  /** Karachi calendar days, inclusive: YYYY-MM-DD */
  @Matches(/^\d{4}-\d{2}-\d{2}$/)
  from: string;

  @Matches(/^\d{4}-\d{2}-\d{2}$/)
  to: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  branchId?: number;
}

export class ExportQueryDto extends RangeQueryDto {
  @IsIn(EXPORT_TYPES)
  type: (typeof EXPORT_TYPES)[number];
}
