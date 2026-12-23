import { Body, Controller, Delete, Get, Param, Patch, Post, Query, Req } from '@nestjs/common';
import { AppointmentStatus } from '@prisma/client';
import { ApiBearerAuth, ApiTags, ApiOperation, ApiResponse, ApiForbiddenResponse } from '@nestjs/swagger';
import { AuthenticatedRequest } from '../auth/types/authenticated-request';
import { ACCESS_TOKEN_SCHEME } from '../auth/constants/api-security';
import { Permission } from '../auth/constants/permissions';
import { UserRole } from '../auth/constants/roles';
import { Permissions } from '../auth/decorators/permissions.decorator';
import { Roles } from '../auth/decorators/roles.decorator';
import {
  CreateDoctorAvailabilityDto,
  CreateClinicClosureDto,
  DoctorAvailabilityQueryDto,
  AppointmentRangeQueryDto,
  DoctorScheduleRangeQueryDto,
  ClinicClosureRangeQueryDto,
  UpdateDoctorAvailabilityDto,
  CancelAppointmentDto,
  CreateAppointmentDto,
  RescheduleAppointmentDto,
  UpdateAppointmentStatusDto,
} from './dto';
import { DoctorAvailabilityService } from './doctor-availability.service';
import { AppointmentsService } from './appointments.service';


const SCHEDULING_ROLES = [UserRole.CLINIC_NURSE, UserRole.CLINIC_STAFF] as const;

@ApiTags('appointments')
@ApiBearerAuth(ACCESS_TOKEN_SCHEME)
@Controller('appointments')
export class AppointmentsController {
  constructor(private readonly appointments: AppointmentsService, private readonly schedules: DoctorAvailabilityService) {}

  @Get('doctors')
  @Roles(UserRole.CLINIC_NURSE, UserRole.CLINIC_STAFF, UserRole.DOCTOR)
  @Permissions(Permission.APPOINTMENTS_READ)
  doctors() { return this.schedules.doctors(); }

  @Get('availability')
  @Roles(UserRole.CLINIC_NURSE, UserRole.CLINIC_STAFF, UserRole.DOCTOR)
  @Permissions(Permission.APPOINTMENTS_READ)
  availability(@Query() query: DoctorAvailabilityQueryDto, @Req() request: AuthenticatedRequest) {
    const doctorId = request.user.roles?.includes(UserRole.DOCTOR) ? request.user.id : query.doctorId;
    return this.schedules.availability({ ...query, doctorId });
  }

  @Get('doctor-schedules')
  @Roles(UserRole.CLINIC_NURSE, UserRole.CLINIC_STAFF, UserRole.DOCTOR)
  @Permissions(Permission.APPOINTMENTS_READ)
  sessions(@Query() query: DoctorScheduleRangeQueryDto, @Req() request: AuthenticatedRequest) {
    const doctorId = request.user.roles?.includes(UserRole.DOCTOR) ? request.user.id : undefined;
    return this.schedules.listSessions(query, doctorId);
  }

  @Post('doctor-schedules')
  @Roles(...SCHEDULING_ROLES)
  @Permissions(Permission.APPOINTMENTS_MANAGE)
  @ApiOperation({ summary: 'Create a dated or weekly recurring doctor schedule' })
  createSession(@Body() dto: CreateDoctorAvailabilityDto, @Req() request: AuthenticatedRequest) { return this.schedules.createSession(dto, request.user.id); }

  @Patch('doctor-schedules/:id')
  @Roles(...SCHEDULING_ROLES)
  @Permissions(Permission.APPOINTMENTS_MANAGE)
  updateSession(@Param('id') id: string, @Body() dto: UpdateDoctorAvailabilityDto, @Req() request: AuthenticatedRequest) { return this.schedules.updateSession(id, dto, request.user.id); }

  @Patch('doctor-schedules/:id/close')
  @Roles(...SCHEDULING_ROLES)
  @Permissions(Permission.APPOINTMENTS_MANAGE)
  closeSession(@Param('id') id: string, @Req() request: AuthenticatedRequest) { return this.schedules.closeSession(id, request.user.id); }

  @Patch('doctor-schedules/:id/reopen')
  @Roles(...SCHEDULING_ROLES)
  @Permissions(Permission.APPOINTMENTS_MANAGE)
  reopenSession(@Param('id') id: string, @Req() request: AuthenticatedRequest) { return this.schedules.setSessionActive(id, true, request.user.id); }

  @Delete('doctor-schedules/:id')
  @Roles(...SCHEDULING_ROLES)
  @Permissions(Permission.APPOINTMENTS_MANAGE)
  deleteSession(@Param('id') id: string, @Req() request: AuthenticatedRequest) { return this.schedules.deleteSession(id, request.user.id); }

  @Get('closures')
  @Roles(UserRole.CLINIC_NURSE, UserRole.CLINIC_STAFF, UserRole.DOCTOR)
  @Permissions(Permission.APPOINTMENTS_READ)
  closures(@Query() query: ClinicClosureRangeQueryDto) { return this.schedules.listClosures(query); }

  @Post('closures')
  @Roles(...SCHEDULING_ROLES)
  @Permissions(Permission.APPOINTMENTS_MANAGE)
  createClosure(@Body() dto: CreateClinicClosureDto, @Req() request: AuthenticatedRequest) { return this.schedules.createClosure(dto, request.user.id); }

  @Patch('closures/:id')
  @Roles(...SCHEDULING_ROLES)
  @Permissions(Permission.APPOINTMENTS_MANAGE)
  updateClosure(@Param('id') id: string, @Body() dto: CreateClinicClosureDto, @Req() request: AuthenticatedRequest) { return this.schedules.updateClosure(id, dto, request.user.id); }

  @Patch('closures/:id/close')
  @Roles(...SCHEDULING_ROLES)
  @Permissions(Permission.APPOINTMENTS_MANAGE)
  closeClosure(@Param('id') id: string, @Req() request: AuthenticatedRequest) { return this.schedules.setClosureActive(id, false, request.user.id); }

  @Patch('closures/:id/reopen')
  @Roles(...SCHEDULING_ROLES)
  @Permissions(Permission.APPOINTMENTS_MANAGE)
  reopenClosure(@Param('id') id: string, @Req() request: AuthenticatedRequest) { return this.schedules.setClosureActive(id, true, request.user.id); }

  @Delete('closures/:id')
  @Roles(...SCHEDULING_ROLES)
  @Permissions(Permission.APPOINTMENTS_MANAGE)
  deleteClosure(@Param('id') id: string, @Req() request: AuthenticatedRequest) { return this.schedules.deleteClosure(id, request.user.id); }

  @Get()
  @Roles(UserRole.CLINIC_NURSE, UserRole.CLINIC_STAFF, UserRole.DOCTOR)
  @Permissions(Permission.APPOINTMENTS_READ)
  @ApiOperation({ summary: 'List upcoming appointments or appointments in a date range', description: 'Doctors only receive appointments assigned to their own account.' })
  @ApiResponse({ status: 200, description: 'Upcoming appointments retrieved.' })
  @ApiForbiddenResponse({ description: 'Insufficient permissions.' })
  upcoming(@Query() query: AppointmentRangeQueryDto, @Req() request: AuthenticatedRequest) {
    const doctorId = request.user.roles?.includes(UserRole.DOCTOR) ? request.user.id : undefined;
    return this.appointments.upcoming(doctorId, query);
  }

  @Get('today')
  @Roles(UserRole.CLINIC_NURSE, UserRole.CLINIC_STAFF, UserRole.DOCTOR)
  @Permissions(Permission.APPOINTMENTS_READ)
  @ApiOperation({ summary: "Today's appointments and linked clinic visits" })
  today(@Req() request: AuthenticatedRequest) {
    const doctorId = request.user.roles?.includes(UserRole.DOCTOR) ? request.user.id : undefined;
    return this.appointments.today(doctorId);
  }

  @Post()
  @Roles(...SCHEDULING_ROLES)
  @Permissions(Permission.APPOINTMENTS_MANAGE)
  @ApiOperation({ summary: 'Book an appointment', description: 'Requires appointments.manage permission.' })
  @ApiResponse({ status: 201, description: 'Appointment created.' })
  @ApiForbiddenResponse({ description: 'Insufficient permissions.' })
  create(@Body() dto: CreateAppointmentDto, @Req() request: AuthenticatedRequest) {
    return this.appointments.create(dto, request.user.id);
  }

  @Patch(':id/status')
  @Roles(...SCHEDULING_ROLES)
  @Permissions(Permission.APPOINTMENTS_MANAGE)
  @ApiOperation({ summary: 'Change an appointment status', description: 'Requires appointments.manage permission.' })
  @ApiResponse({ status: 200, description: 'Appointment status updated.' })
  @ApiForbiddenResponse({ description: 'Insufficient permissions.' })
  updateStatus(
    @Param('id') id: string,
    @Body() dto: UpdateAppointmentStatusDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.appointments.updateStatus(id, dto.status as AppointmentStatus, request.user.id);
  }

  @Post(':id/check-in')
  @Roles(UserRole.CLINIC_NURSE, UserRole.CLINIC_STAFF, UserRole.DOCTOR)
  @Permissions(Permission.APPOINTMENTS_CHECK_IN)
  @ApiOperation({
    summary: 'Check a patient in',
    description: 'Records arrival for the day of the appointment. Requires appointments.check_in permission.',
  })
  @ApiResponse({ status: 201, description: 'Patient checked in.' })
  @ApiForbiddenResponse({ description: 'Insufficient permissions.' })
  checkIn(@Param('id') id: string, @Req() request: AuthenticatedRequest) {
    const doctorId = request.user.roles?.includes(UserRole.DOCTOR) ? request.user.id : undefined;
    return this.appointments.checkIn(id, request.user.id, doctorId);
  }

  @Post(':id/visit')
  @Roles(UserRole.CLINIC_NURSE, UserRole.CLINIC_STAFF, UserRole.DOCTOR)
  @Permissions(Permission.APPOINTMENTS_CHECK_IN)
  @ApiOperation({ summary: 'Create or open the clinic visit linked to an appointment' })
  openVisit(@Param('id') id: string, @Req() request: AuthenticatedRequest) {
    const doctorId = request.user.roles?.includes(UserRole.DOCTOR) ? request.user.id : undefined;
    return this.appointments.checkIn(id, request.user.id, doctorId);
  }

  @Post(':id/reschedule')
  @Roles(...SCHEDULING_ROLES)
  @Permissions(Permission.APPOINTMENTS_MANAGE)
  @ApiOperation({ summary: 'Reschedule an appointment', description: 'Requires appointments.manage permission.' })
  @ApiResponse({ status: 201, description: 'Appointment rescheduled.' })
  @ApiForbiddenResponse({ description: 'Insufficient permissions.' })
  reschedule(
    @Param('id') id: string,
    @Body() dto: RescheduleAppointmentDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.appointments.reschedule(id, dto, request.user.id);
  }

  @Post(':id/cancel')
  @Roles(...SCHEDULING_ROLES)
  @Permissions(Permission.APPOINTMENTS_MANAGE)
  @ApiOperation({ summary: 'Cancel an appointment', description: 'Requires appointments.manage permission.' })
  @ApiResponse({ status: 201, description: 'Appointment cancelled.' })
  @ApiForbiddenResponse({ description: 'Insufficient permissions.' })
  cancel(
    @Param('id') id: string,
    @Body() dto: CancelAppointmentDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.appointments.cancel(id, dto.reason, request.user.id);
  }

  @Post(':id/no-show')
  @Roles(...SCHEDULING_ROLES)
  @Permissions(Permission.APPOINTMENTS_MANAGE)
  @ApiOperation({ summary: 'Mark an appointment as a no-show', description: 'Requires appointments.manage permission.' })
  @ApiResponse({ status: 201, description: 'Appointment marked as a no-show.' })
  @ApiForbiddenResponse({ description: 'Insufficient permissions.' })
  markNoShow(@Param('id') id: string, @Req() request: AuthenticatedRequest) {
    return this.appointments.markNoShow(id, request.user.id);
  }
}
