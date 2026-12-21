import { PatientType, Sex } from '@prisma/client';
import { IsBase64, IsDateString, IsEmail, IsEnum, IsInt, IsObject, IsOptional, IsString, Matches, MaxLength } from 'class-validator';

const INSTITUTIONAL_ID_PATTERN = /^[A-Za-z0-9][A-Za-z0-9._-]{2,49}$/;

export class CreatePatientDto {
  @IsEnum(PatientType)
  type!: PatientType;

  @IsString()
  firstName!: string;

  @IsString()
  lastName!: string;

  @IsOptional()
  @IsEmail()
  @Matches(/^[^@\s]+@brokenshire\.edu\.ph$/i, { message: 'Email must use the @brokenshire.edu.ph domain.' })
  email?: string;

  @IsOptional()
  @IsString()
  middleName?: string;

  @IsOptional()
  @IsString()
  suffix?: string;

  @IsOptional()
  @IsString()
  phone?: string;

  @IsOptional()
  @IsString()
  landline?: string;

  @IsOptional()
  @IsString()
  address?: string;

  @IsOptional()
  @IsEnum(Sex)
  sex?: Sex;

  @IsOptional()
  @IsInt()
  yearLevel?: number;

  @IsOptional()
  @IsString()
  program?: string;

  @IsOptional()
  @IsString()
  department?: string;

  @IsOptional()
  @IsString()
  @Matches(INSTITUTIONAL_ID_PATTERN, { message: 'Student ID must be 3-50 letters, numbers, dots, underscores, or hyphens.' })
  studentId?: string;

  @IsOptional()
  @IsString()
  @Matches(INSTITUTIONAL_ID_PATTERN, { message: 'Employee ID must be 3-50 letters, numbers, dots, underscores, or hyphens.' })
  employeeId?: string;
}

export class UpdatePatientDto {
  @IsOptional()
  @IsEnum(PatientType)
  type?: PatientType;

  @IsOptional()
  @IsString()
  firstName?: string;

  @IsOptional()
  @IsString()
  middleName?: string;

  @IsOptional()
  @IsString()
  lastName?: string;

  @IsOptional()
  @IsEmail()
  @Matches(/^[^@\s]+@brokenshire\.edu\.ph$/i, { message: 'Email must use the @brokenshire.edu.ph domain.' })
  email?: string;

  @IsOptional()
  @IsString()
  phone?: string;

  @IsOptional()
  @IsString()
  landline?: string;

  @IsOptional()
  @IsString()
  address?: string;

  @IsOptional()
  @IsEnum(Sex)
  sex?: Sex;

  @IsOptional()
  @IsInt()
  yearLevel?: number;

  @IsOptional()
  @IsString()
  program?: string;

  @IsOptional()
  @IsString()
  department?: string;

  @IsOptional()
  @IsString()
  @Matches(INSTITUTIONAL_ID_PATTERN, { message: 'Student ID must be 3-50 letters, numbers, dots, underscores, or hyphens.' })
  studentId?: string;

  @IsOptional()
  @IsString()
  @Matches(INSTITUTIONAL_ID_PATTERN, { message: 'Employee ID must be 3-50 letters, numbers, dots, underscores, or hyphens.' })
  employeeId?: string;
}

export class CreateEmergencyContactDto {
  @IsString()
  name!: string;

  @IsString()
  relationship!: string;

  @IsString()
  phone!: string;

  @IsOptional()
  @IsString()
  address?: string;
}

export class CreateMedicalHistoryDto {
  @IsString()
  summary!: string;

  @IsOptional()
  @IsString()
  notes?: string;
}

export class CreateMedicalConditionDto {
  @IsString()
  name!: string;

  @IsOptional()
  @IsDateString()
  diagnosedAt?: string;

  @IsOptional()
  @IsDateString()
  resolvedAt?: string;

  @IsOptional()
  @IsString()
  notes?: string;
}

export class CreateAllergyDto {
  @IsString()
  allergen!: string;

  @IsOptional()
  @IsString()
  reaction?: string;

  @IsOptional()
  @IsString()
  severity?: string;

  @IsOptional()
  @IsString()
  notes?: string;
}

export class UpdatePatientHealthRecordDto {
  @IsOptional() @IsString() guardianName?: string;
  @IsOptional() @IsString() spouseName?: string;
  @IsOptional() @IsString() nationality?: string;
  @IsOptional() @IsString() doctorOfChoice?: string;
  @IsOptional() @IsString() doctorContact?: string;
  @IsOptional() @IsString() hospitalOfChoice?: string;
  @IsOptional() @IsString() hospitalContact?: string;
  @IsOptional() @IsString() presentHistory?: string;
  @IsOptional() @IsString() reviewOfSystems?: string;
  @IsOptional() @IsObject() pastMedicalHistory?: Record<string, unknown>;
  @IsOptional() @IsObject() obGyneHistory?: Record<string, unknown>;
  @IsOptional() @IsObject() familyHistory?: Record<string, unknown>;
  @IsOptional() @IsObject() psychosocialHistory?: Record<string, unknown>;
  @IsOptional() @IsObject() physicalExamination?: Record<string, unknown>;
  @IsOptional() @IsObject() laboratoryExaminations?: Record<string, unknown>;
  @IsOptional() @IsObject() formMetadata?: Record<string, unknown>;
}

export class CreateDocumentDto {
  @IsString() @MaxLength(255) filename!: string;
  @IsString() mimeType!: string;
  @IsBase64() contentBase64!: string;
  @IsOptional() @IsDateString() expiresAt?: string;
}
