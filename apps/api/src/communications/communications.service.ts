import { BadRequestException, ConflictException, ForbiddenException, Injectable, Logger, NotFoundException, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { AuditAction, ConversationStatus, ConversationTopic, NotificationStatus, NotificationType, Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { CreateAnnouncementDto, CreateConversationDto } from './dto';
import { DocumentsService, PrivateDocumentUpload } from '../documents/documents.service';

@Injectable()
export class CommunicationsService implements OnModuleInit, OnModuleDestroy {
  private static readonly PATIENT_MESSAGE_TEMPLATES: Record<string, string> = {
    completed_information: 'I have completed the required information.',
    ask_requirements: 'I would like to ask about my requirements.',
    immunization_question: 'I have a question regarding my immunization record.',
    submitted_documents: 'I have already submitted my documents.',
    medical_requirements_help: 'I need assistance with my medical requirements.',
    request_clarification: 'I would like to request clarification.',
    unable_to_complete: 'I am unable to complete my requirements at the moment.',
  };

  constructor(private readonly prisma: PrismaService, private readonly documents: DocumentsService) {}

  private readonly logger = new Logger(CommunicationsService.name);
  private scheduleTimer?: ReturnType<typeof setInterval>;
  private processingSchedule = false;

  onModuleInit() {
    void this.publishDueAnnouncements();
    this.scheduleTimer = setInterval(() => void this.publishDueAnnouncements(), 15_000);
    this.scheduleTimer.unref();
  }

  onModuleDestroy() {
    clearInterval(this.scheduleTimer);
  }

  async publishDueAnnouncements() {
    if (this.processingSchedule) return;
    this.processingSchedule = true;
    try {
      const now = new Date();
      const due = await this.prisma.announcement.findMany({
        where: { ...this.liveWindow(now), publishedAt: null, scheduledAt: { lte: now } },
        orderBy: { scheduledAt: 'asc' },
        take: 50,
      });
      for (const announcement of due) {
        try {
          await this.publishAnnouncement(announcement.id, announcement.createdById, true);
        } catch (error) {
          if (!(error instanceof ConflictException)) this.logger.error('Scheduled announcement could not be published.', error);
        }
      }
    } catch (error) {
      this.logger.error('Announcement schedule could not be checked.', error);
    } finally {
      this.processingSchedule = false;
    }
  }

  async listAnnouncements(userId: string, history = false) {
    const now = new Date();
    const where = history ? {} : await this.visibleAnnouncements(userId, now);
    const announcements = await this.prisma.announcement.findMany({
      where,
      orderBy: history ? { createdAt: 'desc' } : { publishedAt: 'desc' },
    });
    const receipts = history ? [] : await this.prisma.notification.findMany({
      where: { userId, type: NotificationType.ANNOUNCEMENT },
      select: { announcementId: true, metadata: true, status: true },
    });
    const readIds = new Set(receipts.filter((item) => item.status === NotificationStatus.READ)
      .map((item) => item.announcementId ?? this.announcementMetadataId(item.metadata)));
    return announcements.map((item) => ({
      ...item,
      read: readIds.has(item.id),
      lifecycle: item.status === 'ARCHIVED' ? 'ARCHIVED'
        : item.expiresAt && item.expiresAt <= now ? 'EXPIRED'
        : item.publishedAt ? 'PUBLISHED' : item.scheduledAt ? 'SCHEDULED' : 'DRAFT',
    }));
  }

  async createAnnouncement(dto: CreateAnnouncementDto, actorId: string) {
    const data = await this.announcementData(dto);
    return this.prisma.$transaction(async (tx) => {
      const item = await tx.announcement.create({ data: { ...data, createdById: actorId } });
      await this.announcementAudit(tx, actorId, AuditAction.ANNOUNCEMENT_CREATED, item.id);
      return item;
    });
  }

  async updateAnnouncement(id: string, dto: CreateAnnouncementDto, actorId: string) {
    const item = await this.requireAnnouncement(id);
    if (item.status === 'ARCHIVED') throw new ConflictException('Archived announcements cannot be edited.');
    const data = await this.announcementData(dto, Boolean(item.publishedAt));
    if (item.publishedAt && (data.audience !== item.audience || data.departmentId !== item.departmentId
      || data.programId !== item.programId || data.scheduledAt?.getTime() !== item.scheduledAt?.getTime())) {
      throw new ConflictException('The audience and schedule are fixed after publication.');
    }
    return this.prisma.$transaction(async (tx) => {
      const changed = await tx.announcement.updateMany({
        where: { id, updatedAt: item.updatedAt, status: 'ACTIVE', publishedAt: item.publishedAt },
        data,
      });
      if (!changed.count) throw new ConflictException('Announcement changed. Reload and try again.');
      await this.announcementAudit(tx, actorId, AuditAction.UPDATE, id);
      return tx.announcement.findUniqueOrThrow({ where: { id } });
    });
  }

  async archiveAnnouncement(id: string, actorId: string) {
    return this.prisma.$transaction(async (tx) => {
      const changed = await tx.announcement.updateMany({
        where: { id, status: 'ACTIVE' },
        data: { status: 'ARCHIVED' },
      });
      if (changed.count) await this.announcementAudit(tx, actorId, AuditAction.ARCHIVE, id);
      const item = await tx.announcement.findUnique({ where: { id } });
      if (!item) throw new NotFoundException('Announcement not found.');
      return item;
    });
  }

  async announcementHistory(id: string) {
    await this.requireAnnouncement(id);
    return this.prisma.auditLog.findMany({
      where: { entity: 'Announcement', entityId: id },
      orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
      select: { id: true, action: true, createdAt: true, actor: { select: { displayName: true } } },
    });
  }

  async publishAnnouncement(id: string, actorId: string | null, scheduled = false) {
    const item = await this.requireAnnouncement(id);
    const now = new Date();
    return this.prisma.$transaction(async (tx) => {
      const claimed = await tx.announcement.updateMany({
        where: {
          ...this.liveWindow(now), id, publishedAt: null, updatedAt: item.updatedAt,
          ...(scheduled ? { scheduledAt: { lte: now } } : {}),
        },
        data: { publishedAt: now },
      });
      if (!claimed.count) throw new ConflictException('Announcement is no longer available to publish.');
      const roles = this.audienceRoles(item.audience);
      const recipients = await tx.user.findMany({
        where: {
          status: 'ACTIVE', deletedAt: null,
          ...(roles ? { roles: { some: { role: { name: { in: roles } } } } } : {}),
          ...(item.programId || item.departmentId ? { patient: {
            deletedAt: null,
            OR: [
              { studentProfile: { ...(item.departmentId && { departmentId: item.departmentId }), ...(item.programId && { programId: item.programId }) } },
              ...(!item.programId ? [{ employeeProfile: { departmentId: item.departmentId } }] : []),
            ],
          } } : {}),
        },
        select: { id: true },
      });
      if (recipients.length) {
        await tx.notification.createMany({ data: recipients.map(({ id: userId }) => this.announcementNotification(userId, id)) });
      }
      await this.announcementAudit(tx, actorId, AuditAction.ANNOUNCEMENT_PUBLISHED, id, scheduled ? { scheduled: true } : undefined);
      return tx.announcement.findUniqueOrThrow({ where: { id } });
    });
  }

  async setAnnouncementRead(id: string, userId: string, read: boolean) {
    const visible = await this.visibleAnnouncements(userId, new Date());
    if (!(await this.prisma.announcement.findFirst({ where: { ...visible, id }, select: { id: true } }))) {
      throw new NotFoundException('Announcement not found.');
    }
    const status = read ? NotificationStatus.READ : NotificationStatus.UNREAD;
    await this.prisma.$transaction(async (tx) => {
      const updated = await tx.notification.updateMany({
        where: { userId, type: NotificationType.ANNOUNCEMENT, OR: [
          { announcementId: id }, { metadata: { path: '$.entityId', equals: id } },
        ] },
        data: { status },
      });
      if (!updated.count) await tx.notification.upsert({
        where: { userId_announcementId: { userId, announcementId: id } },
        create: { ...this.announcementNotification(userId, id), status },
        update: { status },
      });
    });
    return { read };
  }

  async listNotifications(userId: string) {
    const notifications = await this.prisma.notification.findMany({ where: { userId }, orderBy: { createdAt: 'desc' }, take: 100 });
    if (!notifications.some((item) => item.type === NotificationType.ANNOUNCEMENT)) return notifications;
    const visible = await this.visibleAnnouncements(userId, new Date());
    const announcements = await this.prisma.announcement.findMany({
      where: { ...visible, id: { in: notifications.flatMap((item) => {
        const id = item.announcementId ?? this.announcementMetadataId(item.metadata);
        return item.type === NotificationType.ANNOUNCEMENT && id ? [id] : [];
      }) } },
      select: { id: true, title: true },
    });
    const titles = new Map(announcements.map((item) => [item.id, item.title]));
    return notifications.flatMap((item) => {
      if (item.type !== NotificationType.ANNOUNCEMENT) return [item];
      const id = item.announcementId ?? this.announcementMetadataId(item.metadata);
      const title = id && titles.get(id);
      return title ? [{ ...item, title, body: 'Open Announcements to read the notice.', metadata: { href: '/announcements', entityId: id } }] : [];
    });
  }

  async markNotificationRead(id: string, userId: string) {
    const notification = await this.prisma.notification.findFirst({ where: { id, userId } });
    if (!notification) throw new NotFoundException('Notification not found.');
    const updated = await this.prisma.notification.update({ where: { id }, data: { status: NotificationStatus.READ } });
    if (notification.type !== NotificationType.ANNOUNCEMENT) return updated;
    return { id: updated.id, status: updated.status };
  }

  markAllNotificationsRead(userId: string) {
    return this.prisma.notification.updateMany({
      where: { userId, status: NotificationStatus.UNREAD },
      data: { status: NotificationStatus.READ },
    });
  }

  private liveWindow(now: Date): Prisma.AnnouncementWhereInput {
    return { status: 'ACTIVE', OR: [{ expiresAt: null }, { expiresAt: { gt: now } }] };
  }

  private async visibleAnnouncements(userId: string, now: Date): Promise<Prisma.AnnouncementWhereInput> {
    const user = await this.prisma.user.findFirst({
      where: { id: userId, status: 'ACTIVE', deletedAt: null },
      select: {
        roles: { select: { role: { select: { name: true } } } },
        patient: { select: {
          deletedAt: true,
          studentProfile: { select: { departmentId: true, programId: true } },
          employeeProfile: { select: { departmentId: true } },
        } },
      },
    });
    if (!user) return { id: { in: [] } };
    const roles = user.roles.map(({ role }) => role.name);
    const audiences = ['ALL', 'STUDENT', 'FACULTY_STAFF', 'CLINIC_STAFF'].filter((audience) => {
      const allowed = this.audienceRoles(audience);
      return !allowed || roles.some((role) => allowed.includes(role));
    });
    const patient = user.patient?.deletedAt === null ? user.patient : null;
    const student = patient?.studentProfile;
    const departments = [student?.departmentId, patient?.employeeProfile?.departmentId].filter((id): id is string => Boolean(id));
    return {
      ...this.liveWindow(now),
      audience: { in: audiences },
      publishedAt: { lte: now },
      AND: [{ OR: [
        { programId: null, OR: [{ departmentId: null }, { departmentId: { in: departments } }] },
        ...(student?.programId ? [{ programId: student.programId, OR: [{ departmentId: null }, { departmentId: student.departmentId }] }] : []),
      ] }],
    };
  }

  private audienceRoles(audience: string) {
    if (audience === 'STUDENT') return ['STUDENT'];
    if (audience === 'FACULTY_STAFF') return ['FACULTY_STAFF'];
    if (audience === 'CLINIC_STAFF') return ['ADMINISTRATOR', 'CLINIC_NURSE', 'CLINIC_STAFF', 'DOCTOR', 'DENTIST'];
    return undefined;
  }

  private async announcementData(dto: CreateAnnouncementDto, alreadyPublished = false) {
    const title = dto.title.trim();
    const body = dto.body.trim();
    if (!title || !body) throw new BadRequestException('Title and message are required.');
    const scheduledAt = dto.scheduledAt ? new Date(dto.scheduledAt) : null;
    const expiresAt = dto.expiresAt ? new Date(dto.expiresAt) : null;
    const departmentId = dto.departmentId ?? null;
    const programId = dto.programId ?? null;
    if (!alreadyPublished && scheduledAt && scheduledAt <= new Date()) {
      throw new BadRequestException('Scheduled publication must be in the future.');
    }
    if (expiresAt && (expiresAt <= new Date() || (scheduledAt && expiresAt <= scheduledAt))) {
      throw new BadRequestException('Expiration must be after today’s current time and scheduled publication.');
    }
    if (programId && !['ALL', 'STUDENT'].includes(dto.audience)) {
      throw new BadRequestException('Program targeting requires the student or everyone audience.');
    }
    if (departmentId && !(await this.prisma.department.findUnique({ where: { id: departmentId } }))) {
      throw new BadRequestException('Department not found.');
    }
    if (programId) {
      const program = await this.prisma.program.findUnique({ where: { id: programId } });
      if (!program || (departmentId && program.departmentId !== departmentId)) {
        throw new BadRequestException('Choose a program in the selected department.');
      }
    }
    return { title, body, audience: dto.audience, scheduledAt, expiresAt, departmentId, programId };
  }

  private async requireAnnouncement(id: string) {
    const item = await this.prisma.announcement.findUnique({ where: { id } });
    if (!item) throw new NotFoundException('Announcement not found.');
    return item;
  }

  private announcementNotification(userId: string, announcementId: string) {
    return {
      userId, announcementId, title: 'New clinic announcement', body: 'Open Announcements to read the notice.',
      type: NotificationType.ANNOUNCEMENT, metadata: { href: '/announcements', entityId: announcementId },
    };
  }

  private announcementMetadataId(metadata: Prisma.JsonValue) {
    if (metadata && typeof metadata === 'object' && !Array.isArray(metadata) && typeof metadata.entityId === 'string') {
      return metadata.entityId;
    }
  }

  private announcementAudit(tx: Prisma.TransactionClient, actorId: string | null, action: AuditAction, entityId: string, metadata?: Prisma.InputJsonValue) {
    return tx.auditLog.create({ data: { actorId, action, entity: 'Announcement', entityId, metadata } });
  }

  async createConversation(dto: CreateConversationDto, actorId: string) {
    const message = this.requireMessage(dto.message);
    const subject = dto.subject.trim();
    if (subject.length < 3) throw new BadRequestException('A subject with at least 3 characters is required.');
    const patient = await this.prisma.patient.findFirst({
      where: { OR: [{ id: dto.patientId }, { patientNumber: dto.patientId }], deletedAt: null },
      include: { user: { select: { id: true, status: true, deletedAt: true } } },
    });
    if (!patient) throw new NotFoundException('Active patient not found.');
    if (!patient.user || patient.user.status !== 'ACTIVE' || patient.user.deletedAt) {
      throw new ConflictException('The patient needs an active linked account before secure messaging can be used.');
    }
    const attachment = dto.attachment ? await this.documents.create(patient.id, actorId, dto.attachment, 'messages') : null;
    try {
      const conversation = await this.prisma.$transaction(async (tx) => {
      const created = await tx.conversation.create({
        data: {
          patientId: patient.id, subject, topic: dto.topic as ConversationTopic,
          repliesEnabled: dto.repliesEnabled ?? true, createdById: actorId,
          relatedType: dto.relatedType || undefined, relatedId: dto.relatedId || undefined,
          participants: { create: [
            { userId: actorId, participantType: 'CLINIC_STAFF', lastReadAt: new Date() },
            { userId: patient.user!.id, participantType: 'PATIENT' },
          ] },
          messages: { create: { senderId: actorId, content: message, allowReply: dto.repliesEnabled ?? true, attachments: attachment ? { create: { documentId: attachment.id } } : undefined } },
        },
      });
      await tx.notification.create({ data: { userId: patient.user!.id, title: 'New clinic message', body: 'You have a new clinic message.', type: NotificationType.CLINIC_MESSAGE, metadata: { href: `/messages/${created.id}`, conversationId: created.id } } });
      await tx.auditLog.create({ data: { actorId, action: AuditAction.CONVERSATION_CREATED, entity: 'Conversation', entityId: created.id, metadata: { patientId: patient.id, topic: dto.topic } } });
      await tx.auditLog.create({ data: { actorId, action: AuditAction.MESSAGE_SENT, entity: 'Conversation', entityId: created.id } });
      return created;
      });
      return this.getConversation(conversation.id, actorId);
    } catch (error) {
      if (attachment) await this.documents.purgeUnlinked(attachment.id);
      throw error;
    }
  }

  async listConversations(userId: string) {
    return this.prisma.conversation.findMany({
      where: { participants: { some: { userId, archivedAt: null } } },
      include: {
        patient: { select: { id: true, patientNumber: true, firstName: true, lastName: true, type: true } },
        messages: { where: { deletedAt: null }, orderBy: { createdAt: 'desc' }, take: 1, include: { sender: { select: { id: true, displayName: true } } } },
        participants: { where: { userId }, select: { lastReadAt: true } },
      },
      orderBy: { updatedAt: 'desc' }, take: 100,
    });
  }

  async getConversation(id: string, userId: string) {
    await this.assertConversationAccess(id, userId);
    return this.prisma.conversation.findUnique({
      where: { id },
      include: {
        patient: { select: { id: true, patientNumber: true, firstName: true, lastName: true, type: true } },
        createdBy: { select: { id: true, displayName: true } },
        participants: { include: { user: { select: { id: true, displayName: true } } } },
        messages: { where: { deletedAt: null }, orderBy: { createdAt: 'asc' }, include: { sender: { select: { id: true, displayName: true } }, attachments: { include: { document: { select: { id: true, filename: true, mimeType: true, sizeBytes: true } } } } } },
      },
    });
  }

  async sendMessage(
    id: string,
    content: string,
    templateOrAttachment: string | PrivateDocumentUpload | undefined,
    attachmentOrUserId: PrivateDocumentUpload | string | undefined,
    userIdOrRoles: string | string[],
    rolesMaybe?: string[],
  ) {
    const legacyCall = Array.isArray(userIdOrRoles);
    const templateKey = legacyCall ? undefined : templateOrAttachment as string | undefined;
    const attachmentUpload = legacyCall ? templateOrAttachment as PrivateDocumentUpload | undefined : attachmentOrUserId as PrivateDocumentUpload | undefined;
    const userId = legacyCall ? attachmentOrUserId as string : userIdOrRoles as string;
    const roles = legacyCall ? userIdOrRoles : rolesMaybe ?? [];
    const conversation = await this.assertConversationAccess(id, userId);
    if (conversation.status !== ConversationStatus.OPEN) throw new ConflictException('Resolved or closed conversations cannot receive new messages.');
    const patientSender = !this.isClinicStaff(roles);
    if (patientSender && !conversation.repliesEnabled) throw new ForbiddenException('Replies are disabled for this conversation.');
    const message = patientSender
      ? this.requirePatientTemplate(templateKey, content)
      : this.requireMessage(content);
    const attachment = attachmentUpload ? await this.documents.create(conversation.patientId, userId, attachmentUpload, 'messages') : null;
    try {
      await this.prisma.$transaction(async (tx) => {
      await tx.conversationParticipant.upsert({ where: { conversationId_userId: { conversationId: id, userId } }, update: { lastReadAt: new Date(), archivedAt: null }, create: { conversationId: id, userId, participantType: patientSender ? 'PATIENT' : 'CLINIC_STAFF', lastReadAt: new Date() } });
      await tx.clinicMessage.create({ data: { conversationId: id, senderId: userId, content: message, allowReply: conversation.repliesEnabled, attachments: attachment ? { create: { documentId: attachment.id } } : undefined } });
      await tx.conversation.update({ where: { id }, data: { updatedAt: new Date() } });
      const recipients = await tx.conversationParticipant.findMany({
        where: { conversationId: id, userId: { not: userId }, archivedAt: null, user: { status: 'ACTIVE', deletedAt: null } },
        select: { userId: true },
      });
      if (recipients.length) await tx.notification.createMany({ data: recipients.map((recipient) => ({ userId: recipient.userId, title: 'New clinic message', body: 'You have a new clinic message.', type: NotificationType.CLINIC_MESSAGE, metadata: { href: `/messages/${id}`, conversationId: id } })) });
      await tx.auditLog.create({ data: { actorId: userId, action: AuditAction.MESSAGE_SENT, entity: 'Conversation', entityId: id } });
      });
      return this.getConversation(id, userId);
    } catch (error) {
      if (attachment) await this.documents.purgeUnlinked(attachment.id);
      throw error;
    }
  }

  async markConversationRead(id: string, userId: string, roles: string[]) {
    await this.assertConversationAccess(id, userId);
    await this.prisma.conversationParticipant.upsert({ where: { conversationId_userId: { conversationId: id, userId } }, update: { lastReadAt: new Date() }, create: { conversationId: id, userId, participantType: this.isClinicStaff(roles) ? 'CLINIC_STAFF' : 'PATIENT', lastReadAt: new Date() } });
    await this.prisma.notification.updateMany({
      where: { userId, type: NotificationType.CLINIC_MESSAGE, status: NotificationStatus.UNREAD, metadata: { path: '$.conversationId', equals: id } },
      data: { status: NotificationStatus.READ },
    });
    await this.prisma.auditLog.create({ data: { actorId: userId, action: AuditAction.CONVERSATION_READ, entity: 'Conversation', entityId: id } });
    return { read: true };
  }

  async setConversationStatus(id: string, status: ConversationStatus, actorId: string, roles: string[]) {
    if (!this.isClinicStaff(roles)) throw new ForbiddenException('Only clinic personnel can change conversation status.');
    await this.assertConversationAccess(id, actorId);
    const updated = await this.prisma.conversation.update({ where: { id }, data: { status, resolvedAt: status === ConversationStatus.RESOLVED ? new Date() : null } });
    await this.prisma.auditLog.create({ data: { actorId, action: status === ConversationStatus.RESOLVED ? AuditAction.CONVERSATION_RESOLVED : AuditAction.CONVERSATION_REOPENED, entity: 'Conversation', entityId: id } });
    return updated;
  }

  private async assertConversationAccess(id: string, userId: string) {
    const conversation = await this.prisma.conversation.findUnique({ where: { id }, include: { participants: { select: { userId: true } } } });
    if (!conversation) throw new NotFoundException('Conversation not found.');
    if (!conversation.participants.some((participant) => participant.userId === userId)) throw new NotFoundException('Conversation not found.');
    return conversation;
  }

  private requireMessage(content: string) {
    const message = content.trim();
    if (!message) throw new BadRequestException('Message content is required.');
    return message;
  }

  private requirePatientTemplate(templateKey: string | undefined, content: string) {
    if (!templateKey || CommunicationsService.PATIENT_MESSAGE_TEMPLATES[templateKey] !== content.trim()) {
      throw new BadRequestException('Select an approved message before replying.');
    }
    return CommunicationsService.PATIENT_MESSAGE_TEMPLATES[templateKey];
  }

  private isClinicStaff(roles: string[]) {
    return roles.some((role) => ['CLINIC_NURSE', 'DOCTOR', 'CLINIC_STAFF'].includes(role));
  }

}
