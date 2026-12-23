import { ForbiddenException, ConflictException, NotFoundException } from '@nestjs/common';
import { NotificationStatus } from '@prisma/client';
import { CommunicationsService } from './communications.service';

describe('CommunicationsService notification ownership', () => {
  const prisma = {
    announcement: {
      findMany: jest.fn(),
    },
    notification: {
      findMany: jest.fn(),
      findFirst: jest.fn(),
      update: jest.fn(),
    },
    user: { findFirst: jest.fn() },
    conversation: {
      findMany: jest.fn(),
      findUnique: jest.fn(),
    },
  };
  const service = new CommunicationsService(prisma as never, {} as never);

  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('shows only published announcements to ordinary readers', async () => {
    prisma.announcement.findMany.mockResolvedValue([]);
    prisma.notification.findMany.mockResolvedValue([]);
    prisma.user.findFirst.mockResolvedValue({
      roles: [{ role: { name: 'STUDENT' } }],
      patient: { deletedAt: null, studentProfile: { departmentId: 'department-1', programId: 'program-1' } },
    });

    await service.listAnnouncements('student-user');

    expect(prisma.announcement.findMany).toHaveBeenCalledWith({
      where: expect.objectContaining({
        status: 'ACTIVE',
        audience: { in: ['ALL', 'STUDENT'] },
        publishedAt: { lte: expect.any(Date) },
        OR: [{ expiresAt: null }, { expiresAt: { gt: expect.any(Date) } }],
        AND: [{ OR: [
          { programId: null, OR: [{ departmentId: null }, { departmentId: { in: ['department-1'] } }] },
          { programId: 'program-1', OR: [{ departmentId: null }, { departmentId: 'department-1' }] },
        ] }],
      }),
      orderBy: { publishedAt: 'desc' },
    });
  });

  it('includes drafts in the publisher history', async () => {
    prisma.announcement.findMany.mockResolvedValue([]);

    await service.listAnnouncements('publisher-user', true);

    expect(prisma.announcement.findMany).toHaveBeenCalledWith({
      where: {},
      orderBy: { createdAt: 'desc' },
    });
  });

  it('marks a notification as read for its owner', async () => {
    const notification = { id: 'notification-1', userId: 'owner-1', status: NotificationStatus.UNREAD };
    prisma.notification.findFirst.mockResolvedValue(notification);
    prisma.notification.update.mockResolvedValue({ ...notification, status: NotificationStatus.READ });

    await expect(service.markNotificationRead(notification.id, notification.userId)).resolves.toMatchObject({
      id: notification.id,
      status: NotificationStatus.READ,
    });
    expect(prisma.notification.findFirst).toHaveBeenCalledWith({
      where: { id: notification.id, userId: notification.userId },
    });
    expect(prisma.notification.update).toHaveBeenCalledWith({
      where: { id: notification.id },
      data: { status: NotificationStatus.READ },
    });
  });

  it('does not mark another user\'s notification as read', async () => {
    prisma.notification.findFirst.mockResolvedValue(null);

    await expect(service.markNotificationRead('notification-1', 'different-user')).rejects.toBeInstanceOf(
      NotFoundException,
    );
    expect(prisma.notification.findFirst).toHaveBeenCalledWith({
      where: { id: 'notification-1', userId: 'different-user' },
    });
    expect(prisma.notification.update).not.toHaveBeenCalled();
  });

  it('limits patient inboxes to conversations where the caller is a participant', async () => {
    prisma.conversation.findMany.mockResolvedValue([]);
    await service.listConversations('patient-user');
    expect(prisma.conversation.findMany).toHaveBeenCalledWith(expect.objectContaining({
      where: { participants: { some: { userId: 'patient-user', archivedAt: null } } },
    }));
  });

  it('does not expose another patient\'s conversation by id', async () => {
    prisma.conversation.findUnique.mockResolvedValue({ id: 'conversation-1', participants: [{ userId: 'owner-user' }] });
    await expect(service.getConversation('conversation-1', 'different-user')).rejects.toBeInstanceOf(NotFoundException);
    expect(prisma.conversation.findUnique).toHaveBeenCalledTimes(1);
  });
});

describe('Scheduled announcement publication', () => {
  it('claims a due announcement once and sends only to the selected student affiliation', async () => {
    const id = 'announcement-1';
    const item = { id, audience: 'STUDENT', departmentId: 'department-1', programId: 'program-1', updatedAt: new Date() };
    const tx = {
      announcement: {
        updateMany: jest.fn().mockResolvedValueOnce({ count: 1 }).mockResolvedValueOnce({ count: 0 }),
        findUniqueOrThrow: jest.fn().mockResolvedValue(item),
      },
      user: { findMany: jest.fn().mockResolvedValue([{ id: 'recipient-1' }]) },
      notification: { createMany: jest.fn() },
      auditLog: { create: jest.fn() },
    };
    const prisma = {
      announcement: { findUnique: jest.fn().mockResolvedValue(item) },
      $transaction: (operation: (client: typeof tx) => unknown) => operation(tx),
    };
    const service = new CommunicationsService(prisma as never, {} as never);

    await service.publishAnnouncement(id, 'author', true);
    await expect(service.publishAnnouncement(id, 'author', true)).rejects.toBeInstanceOf(ConflictException);

    expect(tx.announcement.updateMany).toHaveBeenCalledWith(expect.objectContaining({
      where: expect.objectContaining({ id, publishedAt: null, scheduledAt: { lte: expect.any(Date) } }),
    }));
    expect(tx.user.findMany).toHaveBeenCalledWith(expect.objectContaining({
      where: expect.objectContaining({
        roles: { some: { role: { name: { in: ['STUDENT'] } } } },
        patient: { deletedAt: null, OR: [{ studentProfile: { departmentId: 'department-1', programId: 'program-1' } }] },
      }),
    }));
    expect(tx.notification.createMany).toHaveBeenCalledTimes(1);
    expect(tx.notification.createMany).toHaveBeenCalledWith({
      data: [expect.objectContaining({ userId: 'recipient-1', announcementId: id })],
    });
  });
});


describe('Secure conversation lifecycle', () => {
  const prisma = {
    conversation: { findUnique: jest.fn(), findMany: jest.fn(), update: jest.fn() },
    conversationParticipant: { upsert: jest.fn(), findMany: jest.fn() },
    clinicMessage: { create: jest.fn() },
    notification: { updateMany: jest.fn(), createMany: jest.fn() },
    auditLog: { create: jest.fn() },
    $transaction: jest.fn(),
  };
  const service = new CommunicationsService(prisma as never, {} as never);
  beforeEach(() => {
    jest.clearAllMocks();
    prisma.$transaction.mockImplementation((operation: (client: typeof prisma) => unknown) => operation(prisma));
    prisma.conversation.findUnique.mockResolvedValue({
      id: 'thread', patientId: 'patient', status: 'OPEN', repliesEnabled: true,
      participants: [{ userId: 'patient-user' }],
    });
  });
  it('clears only the caller notifications for the conversation being read', async () => {
    await service.markConversationRead('thread', 'patient-user', ['STUDENT']);
    expect(prisma.notification.updateMany).toHaveBeenCalledWith({
      where: { userId: 'patient-user', type: 'CLINIC_MESSAGE', status: 'UNREAD', metadata: { path: '$.conversationId', equals: 'thread' } },
      data: { status: 'READ' },
    });
  });
  it('does not change read state for a nonparticipant', async () => {
    await expect(service.markConversationRead('thread', 'outsider', ['DOCTOR'])).rejects.toBeInstanceOf(NotFoundException);
    expect(prisma.notification.updateMany).not.toHaveBeenCalled();
    expect(prisma.conversationParticipant.upsert).not.toHaveBeenCalled();
  });
  it('rejects patient replies when replies are disabled', async () => {
    prisma.conversation.findUnique.mockResolvedValue({ status: 'OPEN', repliesEnabled: false, participants: [{ userId: 'patient-user' }] });
    await expect(service.sendMessage('thread', 'Hello', undefined, 'patient-user', ['STUDENT'])).rejects.toBeInstanceOf(ForbiddenException);
  });
  it('rejects new messages in resolved conversations', async () => {
    prisma.conversation.findUnique.mockResolvedValue({ status: 'RESOLVED', participants: [{ userId: 'patient-user' }] });
    await expect(service.sendMessage('thread', 'Hello', undefined, 'patient-user', ['STUDENT'])).rejects.toBeInstanceOf(ConflictException);
  });
  it('omits deleted messages from inbox previews', async () => {
    await service.listConversations('patient-user');
    expect(prisma.conversation.findMany).toHaveBeenCalledWith(expect.objectContaining({
      include: expect.objectContaining({ messages: expect.objectContaining({ where: { deletedAt: null } }) }),
    }));
  });
  it('notifies active conversation recipients without exposing message content', async () => {
    prisma.conversation.findUnique.mockResolvedValue({
      id: 'thread', patientId: 'patient', status: 'OPEN', repliesEnabled: true,
      participants: [{ userId: 'nurse-user' }, { userId: 'patient-user' }],
    });
    prisma.conversationParticipant.findMany.mockResolvedValue([{ userId: 'patient-user' }]);
    await service.sendMessage('thread', 'Private message', undefined, 'nurse-user', ['CLINIC_NURSE']);
    expect(prisma.conversationParticipant.findMany).toHaveBeenCalledWith(expect.objectContaining({
      where: { conversationId: 'thread', userId: { not: 'nurse-user' }, archivedAt: null, user: { status: 'ACTIVE', deletedAt: null } },
    }));
    expect(prisma.notification.createMany).toHaveBeenCalledWith({ data: [expect.objectContaining({
      userId: 'patient-user', body: expect.not.stringContaining('Private message'),
      metadata: { href: '/messages/thread', conversationId: 'thread' },
    })] });
  });
});
