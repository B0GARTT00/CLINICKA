import { CertificateType } from '@prisma/client';
import { ApiProperty } from '@nestjs/swagger';
import { IsDateString, IsEnum, IsInt, IsObject, IsOptional, IsString, Matches, MaxLength, Min } from 'class-validator';

export class CreateCertificateDto {
  @IsString()
  patientId!: string;

  @IsEnum(CertificateType)
  type!: CertificateType;

  @IsString()
  @Matches(/\S/, { message: 'Certificate purpose is required.' })
  purpose!: string;

  @IsOptional()
  @IsDateString({ strict: true })
  validUntil?: string;

  @IsOptional()
  @IsString()
  remarks?: string;

  @IsOptional() @IsString() findings?: string;
  @IsOptional() @IsString() fitnessStatus?: string;
  @IsOptional() @IsString() recommendations?: string;
  @IsOptional() @IsDateString({ strict: true }) followUpAt?: string;
  @IsOptional() @IsString() referredTo?: string;
  @IsOptional() @IsString() confinementType?: string;
  @IsOptional() @IsDateString({ strict: true }) confinementFrom?: string;
  @IsOptional() @IsDateString({ strict: true }) confinementUntil?: string;
  @IsOptional() @IsString() physicianName?: string;
  @IsOptional() @IsString() physicianLicenseNo?: string;
  @IsOptional() @IsString() physicianPtrNo?: string;
  @IsOptional() @IsString() physicianContact?: string;
  @IsOptional() @IsObject() requiredImmunizations?: Record<string, boolean>;
  @IsOptional() @IsInt() @Min(0) lateMinutes?: number;
  @IsOptional() @IsString() lateReason?: string;
  @IsOptional() @IsString() specialCare?: string;
  @IsOptional() @IsObject() healthCounselling?: Record<string, unknown>;
  @IsOptional() @IsObject() patientAcknowledgment?: Record<string, unknown>;
  @IsOptional() @IsDateString() physicianSignedAt?: string;
  @IsOptional() @IsObject() formMetadata?: Record<string, unknown>;
  @IsOptional() @IsString() correctsId?: string;
}

export class RevokeCertificateDto {
  @ApiProperty({ description: 'Reason for revoking the certificate' })
  @IsString()
  @Matches(/\S/, { message: 'Revocation reason is required.' })
  @MaxLength(191)
  reason!: string;
}
