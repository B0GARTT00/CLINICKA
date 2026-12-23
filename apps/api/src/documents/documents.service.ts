import { BadRequestException, ConflictException, ForbiddenException, Inject, Injectable, NotFoundException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { AuditAction } from '@prisma/client';
import { randomUUID } from 'crypto';
import { AuditService } from '../audit/audit.service';
import { PrismaService } from '../prisma/prisma.service';
import { DOCUMENT_MIME_TYPES, MAX_PRIVATE_DOCUMENT_BYTES, PRIVATE_STORAGE, PrivateStorageAdapter, validateDocumentContent } from './private-storage';
import { assertPatientOwnership, isClinicalPrincipal } from '../auth/policies/patient-ownership';

export type PrivateDocumentUpload = { filename: string; mimeType: string; contentBase64: string; expiresAt?: string | Date };

@Injectable()
export class DocumentsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly config: ConfigService,
    @Inject(PRIVATE_STORAGE) private readonly storage: PrivateStorageAdapter,
  ) {}

  async create(patientId: string, actorId: string, upload: PrivateDocumentUpload, prefix = 'documents') {
    const patient = await this.prisma.patient.findFirst({ where: { id: patientId, deletedAt: null } });
    if (!patient) throw new NotFoundException('Patient not found.');
    const content = Buffer.from(upload.contentBase64, 'base64');
    if (!validateDocumentContent(upload.mimeType, content)) {
      throw new BadRequestException(`File must be a valid PDF, JPEG, or PNG and no larger than ${MAX_PRIVATE_DOCUMENT_BYTES / 1024 / 1024} MB.`,
        { cause: { code: 'FILE_UPLOAD_REJECTED' } });
    }
    const extension = DOCUMENT_MIME_TYPES.get(upload.mimeType)!;
    const storageKey = `${prefix}/${randomUUID()}${extension}`;
    await this.storage.put(storageKey, content);
    try {
      const document = await this.prisma.document.create({ data: { patientId, filename: upload.filename, mimeType: upload.mimeType, storageKey, sizeBytes: content.length, isPrivate: true, createdById: actorId, expiresAt: upload.expiresAt ? new Date(upload.expiresAt) : null } });
      await this.audit.record(actorId, AuditAction.CREATE, 'Document', document.id);
      return this.metadata(document);
    } catch (error) {
      await this.storage.delete(storageKey).catch(() => undefined);
      throw error;
    }
  }

  async getMetadata(id: string, requesterId: string) {
    return this.metadata(await this.authorizedDocument(id, requesterId));
  }

  async download(id: string, requesterId: string) {
    const document = await this.authorizedDocument(id, requesterId);
    const buffer = await this.storage.get(document.storageKey);
    await this.audit.record(requesterId, AuditAction.EXPORT, 'Document', document.id, { metadata: { purpose: 'private-document-download' } });
    return { buffer, filename: document.filename, mimeType: document.mimeType };
  }

  async remove(id: string, requesterId: string) {
    const document = await this.authorizedDocument(id, requesterId, true);
    const links = await this.prisma.document.findUnique({ where: { id }, select: { submissions: { select: { id: true }, take: 1 }, certificate: { select: { id: true } }, messageAttachment: { select: { id: true } } } });
    if (links?.submissions.length || links?.certificate || links?.messageAttachment) throw new ConflictException('Linked clinical documents are retained and cannot be deleted.');
    const retentionDays = this.config.get<number>('privateStorage.retentionDays') ?? 0;
    if (retentionDays > 0 && Date.now() - document.createdAt.getTime() < retentionDays * 86_400_000) {
      throw new ConflictException(`This document is subject to a ${retentionDays}-day retention period.`);
    }
    await this.prisma.document.delete({ where: { id } });
    await this.storage.delete(document.storageKey);
    await this.audit.record(requesterId, AuditAction.DELETE, 'Document', id);
    return { deleted: true };
  }

  async purgeUnlinked(id: string) {
    const document = await this.prisma.document.findUnique({
      where: { id },
      include: { submissions: { select: { id: true }, take: 1 }, certificate: { select: { id: true } }, messageAttachment: { select: { id: true } } },
    });
    if (!document || document.submissions.length || document.certificate || document.messageAttachment) return;
    await this.prisma.document.delete({ where: { id } });
    await this.storage.delete(document.storageKey).catch(() => undefined);
  }

  private async authorizedDocument(id: string, requesterId: string, requireClinical = false) {
    const [document, requester] = await Promise.all([
      this.prisma.document.findUnique({ where: { id }, include: { messageAttachment: { select: { message: { select: { conversation: { select: { participants: { select: { userId: true } } } } } } } } } }),
      this.prisma.user.findUnique({ where: { id: requesterId }, include: { roles: { include: { role: true } } } }),
    ]);
    if (!document || !document.isPrivate || !document.patientId) throw new NotFoundException('Private document not found.');
    if (!requester) throw new NotFoundException('User not found.');
    if (document.messageAttachment && !document.messageAttachment.message.conversation.participants.some((participant) => participant.userId === requesterId)) {
      throw new ForbiddenException('You are not authorized to access this message attachment.');
    }
    if (requireClinical && !isClinicalPrincipal(requester)) {
      throw new ForbiddenException('You are not authorized to manage this private document.');
    }
    assertPatientOwnership(requester, document.patientId, 'You are not authorized to access this private document.');
    return document;
  }

  private metadata(document: { id: string; patientId: string | null; filename: string; mimeType: string; sizeBytes: number; isPrivate: boolean; createdAt: Date; expiresAt?: Date | null; createdBy?: { displayName: string; email: string } | null }) {
    return { id: document.id, patientId: document.patientId, filename: document.filename, mimeType: document.mimeType, sizeBytes: document.sizeBytes, isPrivate: document.isPrivate, createdAt: document.createdAt, expiresAt: document.expiresAt ?? null, createdBy: document.createdBy ?? null };
  }
}
