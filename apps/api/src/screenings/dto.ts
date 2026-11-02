import { IsDateString, IsInt, IsNotEmpty, IsOptional, IsString, Min } from 'class-validator';

export class CreateVaccinationDto {
  @IsString()
  patientId!: string;

  @IsString()
  vaccineName!: string;

  @IsString()
  dose!: string;

  @IsDateString()
  receivedAt!: string;

  @IsOptional()
  @IsString()
  manufacturer?: string;

  @IsOptional()
  @IsString()
  lotNumber?: string;

  @IsString()
  @IsNotEmpty()
  sourceProvider!: string;

  @IsOptional()
  @IsString()
  vaccineType?: string;

  @IsOptional()
  @IsInt()
  @Min(1)
  doseNumber?: number;

  @IsOptional()
  @IsDateString()
  nextDueAt?: string;
}

export class UpdateVaccinationDto extends CreateVaccinationDto {}

export class CreateScreeningDto {
  @IsString()
  patientId!: string;

  @IsString()
  screeningType!: string;

  @IsDateString()
  screenedAt!: string;

  @IsString()
  result!: string;

  @IsOptional()
  @IsString()
  findings?: string;

  @IsOptional()
  @IsString()
  recommendations?: string;
}
