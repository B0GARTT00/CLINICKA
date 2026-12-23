import { InventoryTransactionType } from '@prisma/client';
import { IsDateString, IsEnum, IsIn, IsInt, IsOptional, IsString, Matches, Max, MaxLength, Min, MinLength } from 'class-validator';
import { Type } from 'class-transformer';

export class CreateMedicineDto {
  @IsString()
  @Matches(/\S/, { message: 'Medicine name is required.' })
  name!: string;

  @IsOptional()
  @IsString()
  genericName?: string;

  @IsOptional()
  @IsString()
  brand?: string;

  @IsOptional() @IsString() @MaxLength(191)
  category?: string | null;

  @IsString()
  @Matches(/\S/, { message: 'Dosage form is required.' })
  dosageForm!: string;

  @IsString()
  @Matches(/\S/, { message: 'Unit is required.' })
  unit!: string;

  @IsInt()
  @Min(0)
  reorderLevel!: number;
}

export class StockInDto {
  @IsString()
  medicineId!: string;

  @IsString()
  @Matches(/\S/, { message: 'Batch number is required.' })
  batchNumber!: string;

  @IsDateString({ strict: true })
  expiresAt!: string;

  @IsInt()
  @Min(1)
  quantity!: number;

  @IsOptional()
  @IsString() @MaxLength(160)
  supplier?: string;
}

export class InventoryTransactionQueryDto {
  @IsOptional() @IsString()
  batchId?: string;

  @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(100000)
  page?: number;
  @IsOptional()
  @IsEnum(InventoryTransactionType)
  type?: InventoryTransactionType;

  @IsOptional()
  @IsString()
  medicineId?: string;

  @IsOptional()
  @IsString()
  search?: string;

  @IsOptional()
  @IsDateString()
  from?: string;

  @IsOptional()
  @IsDateString()
  to?: string;
}

export class UpdateMedicineInventoryDto {
  @IsOptional() @IsString() @MaxLength(191)
  category?: string | null;

  @IsOptional() @IsInt() @Min(0)
  reorderLevel?: number;
}

export class AdjustStockDto {
  @IsIn(['ADJUSTMENT', 'DAMAGED', 'LOST', 'EXPIRED'])
  type!: 'ADJUSTMENT' | 'DAMAGED' | 'LOST' | 'EXPIRED';

  // Signed change for adjustments; a positive magnitude for disposal/loss.
  @IsInt()
  quantity!: number;

  @IsInt() @Min(0)
  expectedQuantity!: number;

  @IsString() @MinLength(1) @MaxLength(160)
  reason!: string;
}

export class ReconcileStockDto {
  @IsInt() @Min(0)
  countedQuantity!: number;

  @IsInt() @Min(0)
  expectedQuantity!: number;

  @IsInt()
  expectedLedgerQuantity!: number;

  @IsString() @MinLength(1) @MaxLength(160)
  reason!: string;
}
