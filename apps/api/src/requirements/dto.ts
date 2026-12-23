import { RequirementStatus } from '@prisma/client';
import { IsArray, IsDateString, IsEnum, IsIn, IsInt, IsOptional, IsString, Matches, Min } from 'class-validator';

export class CreateRequirementDto {
  @IsString()
  @Matches(/\S/, { message: 'Requirement name is required.' })
  name!: string;

  @IsOptional()
  @IsString()
  description?: string;

  @IsString()
  @IsIn(['ALL', 'STUDENT', 'COLLEGE', 'FACULTY', 'STAFF', 'FACULTY_STAFF'])
  applicableTo!: string;

  @IsOptional() @IsArray() @IsString({ each: true }) departmentIds?: string[];
  @IsOptional() @IsArray() @IsString({ each: true }) programIds?: string[];
  @IsOptional() @IsArray() @IsInt({ each: true }) @Min(1, { each: true }) yearLevels?: number[];

  @IsString()
  academicYearId!: string;

  @IsOptional()
  @IsString()
  semesterId?: string;

  @IsOptional()
  @IsDateString({ strict: true })
  deadline?: string;
}

export class UpdateRequirementDto {
  @IsOptional() @IsString() @Matches(/\S/, { message: 'Requirement name is required.' }) name?: string;
  @IsOptional() @IsString() description?: string;
  @IsOptional() @IsString() @IsIn(['ALL', 'STUDENT', 'COLLEGE', 'FACULTY', 'STAFF', 'FACULTY_STAFF']) applicableTo?: string;
  @IsOptional() @IsArray() @IsString({ each: true }) departmentIds?: string[];
  @IsOptional() @IsArray() @IsString({ each: true }) programIds?: string[];
  @IsOptional() @IsArray() @IsInt({ each: true }) @Min(1, { each: true }) yearLevels?: number[];
  @IsOptional() @IsString() academicYearId?: string;
  @IsOptional() @IsString() semesterId?: string | null;
  @IsOptional() @IsDateString({ strict: true }) deadline?: string | null;
}

export class CreateSubmissionDto {
  @IsString()
  requirementId!: string;

  @IsString()
  patientId!: string;

  @IsOptional()
  @IsString()
  documentId?: string;

  @IsOptional()
  @IsDateString()
  expiresAt?: string;
}

export class ReviewSubmissionDto {
  @IsEnum(RequirementStatus)
  status!: RequirementStatus;

  @IsOptional()
  @IsString()
  notes?: string;

  @IsOptional()
  @IsDateString()
  expiresAt?: string;
}
