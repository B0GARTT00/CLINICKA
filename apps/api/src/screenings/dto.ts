import { IsDateString, IsInt, IsNotEmpty, IsOptional, IsString, Matches, Min } from 'class-validator';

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
  @Matches(/\S/, { message: 'Screening type is required.' })
  screeningType!: string;

  @IsDateString({ strict: true })
  screenedAt!: string;

  @IsString()
  @Matches(/\S/, { message: 'Result is required.' })
  result!: string;

  @IsOptional()
  @IsString()
  findings?: string;

  @IsOptional()
  @IsString()
  recommendations?: string;
}
