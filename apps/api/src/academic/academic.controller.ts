import { Body, Controller, Get, Param, Post, Req } from '@nestjs/common';
import { ApiBearerAuth, ApiTags, ApiOperation, ApiResponse, ApiForbiddenResponse } from '@nestjs/swagger';
import { AuthenticatedRequest } from '../auth/types/authenticated-request';
import { ACCESS_TOKEN_SCHEME } from '../auth/constants/api-security';
import { Permission } from '../auth/constants/permissions';
import { UserRole } from '../auth/constants/roles';
import { Permissions } from '../auth/decorators/permissions.decorator';
import { Roles } from '../auth/decorators/roles.decorator';
import { AcademicService } from './academic.service';
import { CreateAcademicYearDto, CreateSemesterDto } from './dto';


@ApiTags('academic-years')
@ApiBearerAuth(ACCESS_TOKEN_SCHEME)
@Controller('academic-years')
export class AcademicController {
  constructor(private readonly academic: AcademicService) {}

  @Get('active')
  @Roles(UserRole.ADMINISTRATOR, UserRole.CLINIC_NURSE, UserRole.CLINIC_STAFF, UserRole.DOCTOR, UserRole.DENTIST, UserRole.STUDENT, UserRole.FACULTY_STAFF)
  @Permissions(Permission.ACADEMIC_READ)
  @ApiOperation({ summary: 'Get the globally active academic year and semester' })
  activePeriod() {
    return this.academic.activePeriod();
  }

  @Get()
  @Roles(UserRole.ADMINISTRATOR, UserRole.CLINIC_NURSE, UserRole.CLINIC_STAFF)
  @Permissions(Permission.ACADEMIC_READ)
  @ApiOperation({ summary: 'List academic years and semesters', description: 'Requires academic.read permission.' })
  @ApiForbiddenResponse({ description: 'Insufficient permissions.' })
  list() {
    return this.academic.list();
  }

  @Post()
  @Roles(UserRole.ADMINISTRATOR)
  @Permissions(Permission.ACADEMIC_MANAGE)
  @ApiOperation({ summary: 'Create an academic year', description: 'Requires academic.manage permission.' })
  @ApiResponse({ status: 201, description: 'Academic year created.' })
  @ApiForbiddenResponse({ description: 'Insufficient permissions.' })
  createYear(@Body() dto: CreateAcademicYearDto, @Req() request: AuthenticatedRequest) {
    return this.academic.createYear(dto, request.user.id);
  }

  @Post('semesters')
  @Roles(UserRole.ADMINISTRATOR)
  @Permissions(Permission.ACADEMIC_MANAGE)
  @ApiOperation({ summary: 'Create a semester', description: 'Requires academic.manage permission.' })
  @ApiResponse({ status: 201, description: 'Semester created.' })
  @ApiForbiddenResponse({ description: 'Insufficient permissions.' })
  createSemester(@Body() dto: CreateSemesterDto, @Req() request: AuthenticatedRequest) {
    return this.academic.createSemester(dto, request.user.id);
  }

  @Post(':id/activate')
  @Roles(UserRole.ADMINISTRATOR)
  @Permissions(Permission.ACADEMIC_MANAGE)
  @ApiOperation({ summary: 'Activate one academic year and deactivate every other academic period' })
  activateYear(@Param('id') id: string) {
    return this.academic.activateYear(id);
  }

  @Post('semesters/:id/activate')
  @Roles(UserRole.ADMINISTRATOR)
  @Permissions(Permission.ACADEMIC_MANAGE)
  @ApiOperation({ summary: 'Activate one semester and its owning academic year' })
  activateSemester(@Param('id') id: string) {
    return this.academic.activateSemester(id);
  }

  @Post(':id/archive')
  @Roles(UserRole.ADMINISTRATOR)
  @Permissions(Permission.ACADEMIC_MANAGE)
  @ApiOperation({ summary: 'Archive an inactive academic year and its semesters' })
  archiveYear(@Param('id') id: string, @Req() request: AuthenticatedRequest) {
    return this.academic.archiveYear(id, request.user.id);
  }

  @Post('semesters/:id/archive')
  @Roles(UserRole.ADMINISTRATOR)
  @Permissions(Permission.ACADEMIC_MANAGE)
  @ApiOperation({ summary: 'Archive an inactive semester' })
  archiveSemester(@Param('id') id: string, @Req() request: AuthenticatedRequest) {
    return this.academic.archiveSemester(id, request.user.id);
  }
}
