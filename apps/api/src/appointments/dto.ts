import { AppointmentPriority, AppointmentStatus, AppointmentType, ClinicClosureType } from '@prisma/client';
import { IsBoolean, IsDateString, IsEnum, IsInt, IsOptional, IsString, Max, Min, Matches, MinLength } from 'class-validator';
import { Type } from 'class-transformer';

export class CreateAppointmentDto {
  @IsString()
  @Matches(/\S/, { message: 'Patient is required.' })
  patientId!: string;

  @IsDateString({ strict: true })
  scheduledAt!: string;

  @IsOptional()
  @IsInt()
  @Min(10)
  @Max(240)
  durationMins?: number;

  @IsString()
  @Matches(/\S/, { message: 'Purpose is required.' })
  purpose!: string;

  @IsOptional()
  @IsEnum(AppointmentType)
  type?: AppointmentType;

  @IsOptional()
  @IsEnum(AppointmentPriority)
  priority?: AppointmentPriority;

  @IsString()
  @MinLength(1)
  assignedToId!: string;

  @IsOptional()
  @IsString()
  notes?: string;
}

export class UpdateAppointmentStatusDto {
  @IsEnum(AppointmentStatus)
  status!: AppointmentStatus;
}

export class RescheduleAppointmentDto {
  @IsOptional() @IsString() @MinLength(1) assignedToId?: string;
  @IsDateString({ strict: true })
  scheduledAt!: string;

  @IsOptional()
  @IsInt()
  @Min(10)
  @Max(240)
  durationMins?: number;

  @IsOptional()
  @IsString()
  reason?: string;
}

export class DoctorAvailabilityQueryDto {
  @IsString() @MinLength(1) doctorId!: string;
  @IsDateString({ strict: true }) @Matches(/^\d{4}-\d{2}-\d{2}$/) from!: string;
  @IsDateString({ strict: true }) @Matches(/^\d{4}-\d{2}-\d{2}$/) to!: string;
  @IsOptional() @Type(() => Number) @IsInt() @Min(10) @Max(240) durationMins?: number;
  @IsOptional() @IsString() patientId?: string;
}

export class AppointmentRangeQueryDto {
  @IsOptional() @IsDateString({ strict: true }) @Matches(/^\d{4}-\d{2}-\d{2}$/) from?: string;
  @IsOptional() @IsDateString({ strict: true }) @Matches(/^\d{4}-\d{2}-\d{2}$/) to?: string;
  /** Include terminal appointments so a day can be used as a handoff history. */
  @IsOptional() @Type(() => Boolean) @IsBoolean() includeHistory?: boolean;
}

export class DoctorScheduleRangeQueryDto extends AppointmentRangeQueryDto {
  @IsOptional() @IsString() doctorId?: string;
}

export class CreateDoctorAvailabilityDto {
  @IsString() @MinLength(1) doctorId!: string;
  @IsDateString() startsAt!: string;
  @IsDateString() endsAt!: string;
  @IsOptional() @IsBoolean() recursWeekly?: boolean;
  @IsOptional() @IsDateString({ strict: true }) @Matches(/^\d{4}-\d{2}-\d{2}$/) recurrenceEndsAt?: string;
}

export class UpdateDoctorAvailabilityDto extends CreateDoctorAvailabilityDto {}

export class ClinicClosureRangeQueryDto extends AppointmentRangeQueryDto {}

export class CreateClinicClosureDto {
  @IsString() @MinLength(1) title!: string;
  @IsEnum(ClinicClosureType) type!: ClinicClosureType;
  @IsDateString() startsAt!: string;
  @IsDateString() endsAt!: string;
}

export class CancelAppointmentDto {
  @IsOptional()
  @IsString()
  reason?: string;
}
