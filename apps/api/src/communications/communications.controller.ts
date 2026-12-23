import { Body, Controller, Get, Param, Patch, Post, Query, Req } from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiNotFoundResponse,
  ApiOperation,
  ApiParam,
  ApiResponse,
  ApiForbiddenResponse,
  ApiTags,
} from '@nestjs/swagger';
import { AuthenticatedRequest } from '../auth/types/authenticated-request';
import { ACCESS_TOKEN_SCHEME } from '../auth/constants/api-security';
import { Permission } from '../auth/constants/permissions';
import { UserRole } from '../auth/constants/roles';
import { Permissions } from '../auth/decorators/permissions.decorator';
import { Roles } from '../auth/decorators/roles.decorator';
import { CommunicationsService } from './communications.service';
import { CreateAnnouncementDto, CreateConversationDto, SendClinicMessageDto, SetAnnouncementReadDto } from './dto';
import { ConversationStatus } from '@prisma/client';


/** Notifications are readable by every authenticated role. */
const ALL_ROLES = [
  UserRole.ADMINISTRATOR,
  UserRole.CLINIC_NURSE,
  UserRole.CLINIC_STAFF,
  UserRole.DOCTOR,
  UserRole.DENTIST,
  UserRole.STUDENT,
  UserRole.FACULTY_STAFF,
] as const;

/** Publishing announcements is limited to staff responsible for clinic comms. */
const PUBLISHER_ROLES = [UserRole.ADMINISTRATOR, UserRole.CLINIC_NURSE, UserRole.CLINIC_STAFF] as const;
const MESSAGE_ROLES = [UserRole.CLINIC_NURSE, UserRole.CLINIC_STAFF, UserRole.DOCTOR, UserRole.STUDENT, UserRole.FACULTY_STAFF] as const;
const MESSAGE_STAFF_ROLES = [UserRole.CLINIC_NURSE, UserRole.CLINIC_STAFF, UserRole.DOCTOR] as const;

@ApiTags('communications')
@ApiBearerAuth(ACCESS_TOKEN_SCHEME)
@Controller()
export class CommunicationsController {
  constructor(private readonly communications: CommunicationsService) {}

  @Post('conversations')
  @Roles(...MESSAGE_STAFF_ROLES)
  @Permissions(Permission.MESSAGES_MANAGE)
  @ApiOperation({ summary: 'Start a secure patient conversation', description: 'Clinic personnel only. Supports one optional private PDF, JPEG, or PNG attachment.' })
  createConversation(@Body() dto: CreateConversationDto, @Req() request: AuthenticatedRequest) { return this.communications.createConversation(dto, request.user.id); }

  @Get('conversations')
  @Roles(...MESSAGE_ROLES)
  @Permissions(Permission.MESSAGES_READ)
  @ApiOperation({ summary: 'List secure conversations where the caller is a participant' })
  listConversations(@Req() request: AuthenticatedRequest) { return this.communications.listConversations(request.user.id); }

  @Get('conversations/:id')
  @Roles(...MESSAGE_ROLES)
  @Permissions(Permission.MESSAGES_READ)
  @ApiOperation({ summary: 'Open a participant-authorized secure conversation' })
  getConversation(@Param('id') id: string, @Req() request: AuthenticatedRequest) { return this.communications.getConversation(id, request.user.id); }

  @Post('conversations/:id/messages')
  @Roles(...MESSAGE_ROLES)
  @Permissions(Permission.MESSAGES_READ)
  @ApiOperation({ summary: 'Reply to a secure conversation', description: 'Supports one optional private PDF, JPEG, or PNG attachment.' })
  sendMessage(@Param('id') id: string, @Body() dto: SendClinicMessageDto, @Req() request: AuthenticatedRequest) { return this.communications.sendMessage(id, dto.content, dto.templateKey, dto.attachment, request.user.id, request.user.roles ?? []); }

  @Post('conversations/:id/read')
  @Roles(...MESSAGE_ROLES)
  @Permissions(Permission.MESSAGES_READ)
  @ApiOperation({ summary: 'Mark a secure conversation as read' })
  readConversation(@Param('id') id: string, @Req() request: AuthenticatedRequest) { return this.communications.markConversationRead(id, request.user.id, request.user.roles ?? []); }

  @Post('conversations/:id/resolve')
  @Roles(...MESSAGE_STAFF_ROLES)
  @Permissions(Permission.MESSAGES_MANAGE)
  @ApiOperation({ summary: 'Resolve a secure conversation' })
  resolveConversation(@Param('id') id: string, @Req() request: AuthenticatedRequest) { return this.communications.setConversationStatus(id, ConversationStatus.RESOLVED, request.user.id, request.user.roles ?? []); }

  @Post('conversations/:id/reopen')
  @Roles(...MESSAGE_STAFF_ROLES)
  @Permissions(Permission.MESSAGES_MANAGE)
  @ApiOperation({ summary: 'Reopen a resolved secure conversation' })
  reopenConversation(@Param('id') id: string, @Req() request: AuthenticatedRequest) { return this.communications.setConversationStatus(id, ConversationStatus.OPEN, request.user.id, request.user.roles ?? []); }

  @Get('announcements')
  @Roles(...ALL_ROLES)
  @Permissions(Permission.ANNOUNCEMENTS_READ)
  @ApiOperation({ summary: 'List published announcements; publishers also see drafts' })
  @ApiResponse({ status: 200, description: 'Announcements retrieved.' })
  @ApiForbiddenResponse({ description: 'Insufficient permissions.' })
  listAnnouncements(@Req() request: AuthenticatedRequest, @Query('history') history?: string) {
    const publisher = request.user.roles?.some((role) => PUBLISHER_ROLES.includes(role as typeof PUBLISHER_ROLES[number])) ?? false;
    return this.communications.listAnnouncements(request.user.id, publisher && history === 'true');
  }

  @Post('announcements')
  @Roles(...PUBLISHER_ROLES)
  @Permissions(Permission.ANNOUNCEMENTS_MANAGE)
  @ApiOperation({ summary: 'Draft an announcement', description: 'Requires announcements.manage permission.' })
  @ApiResponse({ status: 201, description: 'Announcement drafted.' })
  @ApiForbiddenResponse({ description: 'Insufficient permissions.' })
  createAnnouncement(@Body() dto: CreateAnnouncementDto, @Req() request: AuthenticatedRequest) {
    return this.communications.createAnnouncement(dto, request.user.id);
  }

  @Post('announcements/:id/publish')
  @Roles(...PUBLISHER_ROLES)
  @Permissions(Permission.ANNOUNCEMENTS_MANAGE)
  @ApiOperation({ summary: 'Publish a drafted announcement', description: 'Requires announcements.manage permission.' })
  @ApiParam({ name: 'id', description: 'Announcement ID', example: '123e4567-e89b-12d3-a456-426614174000' })
  @ApiResponse({ status: 201, description: 'Announcement published.' })
  @ApiForbiddenResponse({ description: 'Insufficient permissions.' })
  publishAnnouncement(@Param('id') id: string, @Req() request: AuthenticatedRequest) {
    return this.communications.publishAnnouncement(id, request.user.id);
  }

  @Patch('announcements/:id')
  @Roles(...PUBLISHER_ROLES)
  @Permissions(Permission.ANNOUNCEMENTS_MANAGE)
  updateAnnouncement(@Param('id') id: string, @Body() dto: CreateAnnouncementDto, @Req() request: AuthenticatedRequest) {
    return this.communications.updateAnnouncement(id, dto, request.user.id);
  }

  @Post('announcements/:id/archive')
  @Roles(...PUBLISHER_ROLES)
  @Permissions(Permission.ANNOUNCEMENTS_MANAGE)
  archiveAnnouncement(@Param('id') id: string, @Req() request: AuthenticatedRequest) {
    return this.communications.archiveAnnouncement(id, request.user.id);
  }

  @Get('announcements/:id/history')
  @Roles(...PUBLISHER_ROLES)
  @Permissions(Permission.ANNOUNCEMENTS_MANAGE)
  announcementHistory(@Param('id') id: string) {
    return this.communications.announcementHistory(id);
  }

  @Patch('announcements/:id/read')
  @Roles(...ALL_ROLES)
  @Permissions(Permission.ANNOUNCEMENTS_READ)
  setAnnouncementRead(@Param('id') id: string, @Body() dto: SetAnnouncementReadDto, @Req() request: AuthenticatedRequest) {
    return this.communications.setAnnouncementRead(id, request.user.id, dto.read);
  }

  @Get('notifications')
  @Roles(...ALL_ROLES)
  @Permissions(Permission.NOTIFICATIONS_READ)
  @ApiOperation({
    summary: 'List the caller\'s notifications',
    description: 'Returns only notifications addressed to the authenticated user. Requires notifications.read permission.',
  })
  @ApiResponse({ status: 200, description: 'Notifications retrieved.' })
  @ApiForbiddenResponse({ description: 'Insufficient permissions.' })
  listNotifications(@Req() request: AuthenticatedRequest) {
    return this.communications.listNotifications(request.user.id);
  }

  @Post('notifications/read-all')
  @Roles(...ALL_ROLES)
  @Permissions(Permission.NOTIFICATIONS_READ)
  @ApiOperation({ summary: 'Mark all of the caller\'s notifications as read' })
  markAllNotificationsRead(@Req() request: AuthenticatedRequest) {
    return this.communications.markAllNotificationsRead(request.user.id);
  }

  @Post('notifications/:id/read')
  @Roles(...ALL_ROLES)
  @Permissions(Permission.NOTIFICATIONS_READ)
  @ApiOperation({
    summary: 'Mark one of the current user\'s notifications as read',
    description:
      'Marks a notification as READ only when it belongs to the authenticated user. Other users receive a not-found response.',
  })
  @ApiParam({ name: 'id', description: 'Notification ID', example: '123e4567-e89b-12d3-a456-426614174000' })
  @ApiResponse({ status: 200, description: 'The owner notification was marked as READ.' })
  @ApiForbiddenResponse({ description: 'Insufficient permissions.' })
  @ApiNotFoundResponse({ description: 'Notification not found for the authenticated user.' })
  markNotificationRead(@Param('id') id: string, @Req() request: AuthenticatedRequest) {
    return this.communications.markNotificationRead(id, request.user.id);
  }
}
