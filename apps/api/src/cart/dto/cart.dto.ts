import { IsInt, Max, Min } from 'class-validator';

export const MAX_QTY_PER_ITEM = 20;

export class AddToCartDto {
  @IsInt()
  @Min(1)
  variantId: number;

  @IsInt()
  @Min(1)
  @Max(MAX_QTY_PER_ITEM)
  quantity: number;
}

export class UpdateCartItemDto {
  @IsInt()
  @Min(1)
  @Max(MAX_QTY_PER_ITEM)
  quantity: number;
}

export class SetCartBranchDto {
  @IsInt()
  @Min(1)
  branchId: number;
}
