import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { AuditAction, CertificateStatus, CertificateType, NotificationType, Prisma } from '@prisma/client';
import { CreateCertificateDto } from './dto';
import { notifyPatient } from '../communications/clinic-notifications';

const certificateInclude = {
  patient: true,
  issuedBy: { select: { displayName: true } },
  revokedBy: { select: { displayName: true } },
  corrects: { select: { id: true, issuedAt: true } },
  correctedBy: { select: { id: true, issuedAt: true } },
} satisfies Prisma.MedicalCertificateInclude;

type CertificateWithRelations = Prisma.MedicalCertificateGetPayload<{ include: typeof certificateInclude }>;

function certificateNumber(certificate: Pick<CertificateWithRelations, 'id' | 'issuedAt'>) {
  return `CLN-${certificate.issuedAt.getFullYear()}-${certificate.id.slice(0, 8).toUpperCase()}`;
}

@Injectable()
export class CertificatesService {
  constructor(private readonly prisma: PrismaService) {}

  async list() {
    const certificates = await this.prisma.medicalCertificate.findMany({ include: certificateInclude, orderBy: { issuedAt: 'desc' } });
    return certificates.map((certificate) => ({ ...certificate, certificateNumber: certificateNumber(certificate) }));
  }

  async listMine(userId: string) {
    const user = await this.prisma.user.findUnique({ where: { id: userId }, select: { patientId: true } });
    if (!user?.patientId) return [];
    const certificates = await this.prisma.medicalCertificate.findMany({
      where: { patientId: user.patientId, sentAt: { not: null } },
      include: certificateInclude,
      orderBy: { issuedAt: 'desc' },
    });
    return certificates.map((certificate) => ({ ...certificate, certificateNumber: certificateNumber(certificate) }));
  }

  async create(dto: CreateCertificateDto, issuerId: string) {
    if (!dto.purpose.trim()) throw new BadRequestException('Certificate purpose is required.');
    if (dto.confinementFrom && dto.confinementUntil && new Date(dto.confinementUntil) < new Date(dto.confinementFrom)) {
      throw new BadRequestException('Confinement end cannot be before its start.');
    }
    const patient = await this.prisma.patient.findFirst({ where: { OR: [{ id: dto.patientId }, { patientNumber: dto.patientId }], deletedAt: null } });
    if (!patient) throw new NotFoundException('Active patient not found.');

    const certificate = await this.prisma.$transaction(async (transaction) => {
      if (dto.correctsId) {
        const original = await transaction.medicalCertificate.findUnique({ where: { id: dto.correctsId }, select: { id: true, patientId: true, status: true } });
        if (!original) throw new NotFoundException('Certificate to correct not found.');
        if (original.patientId !== patient.id) throw new BadRequestException('A correction must belong to the same patient as the certificate it corrects.');
        const claimed = await transaction.medicalCertificate.updateMany({
          where: { id: dto.correctsId, status: CertificateStatus.ACTIVE },
          data: { status: CertificateStatus.CORRECTED },
        });
        if (!claimed.count) throw new ConflictException('Only active certificates can be corrected.');
        await transaction.auditLog.create({ data: { actorId: issuerId, action: AuditAction.MEDICAL_CERTIFICATE_CORRECTED, entity: 'MedicalCertificate', entityId: dto.correctsId } });
      }
      const created = await transaction.medicalCertificate.create({ data: {
        patientId: patient.id, type: dto.type as CertificateType, purpose: dto.purpose,
        validUntil: dto.validUntil ? new Date(dto.validUntil) : undefined, issuedById: issuerId, remarks: dto.remarks,
        findings: dto.findings, fitnessStatus: dto.fitnessStatus, recommendations: dto.recommendations,
        followUpAt: dto.followUpAt ? new Date(dto.followUpAt) : undefined, referredTo: dto.referredTo,
        confinementType: dto.confinementType,
        confinementFrom: dto.confinementFrom ? new Date(dto.confinementFrom) : undefined,
        confinementUntil: dto.confinementUntil ? new Date(dto.confinementUntil) : undefined,
        physicianName: dto.physicianName, physicianLicenseNo: dto.physicianLicenseNo,
        physicianPtrNo: dto.physicianPtrNo, physicianContact: dto.physicianContact,
        requiredImmunizations: dto.requiredImmunizations as Prisma.InputJsonValue | undefined,
        lateMinutes: dto.lateMinutes, lateReason: dto.lateReason, specialCare: dto.specialCare,
        healthCounselling: dto.healthCounselling as Prisma.InputJsonValue | undefined,
        patientAcknowledgment: dto.patientAcknowledgment as Prisma.InputJsonValue | undefined,
        physicianSignedAt: dto.physicianSignedAt ? new Date(dto.physicianSignedAt) : undefined,
        formMetadata: dto.formMetadata as Prisma.InputJsonValue | undefined,
        correctsId: dto.correctsId,
      },
      include: certificateInclude,
      });
      await notifyPatient(transaction, patient.id, 'MEDICAL_CERTIFICATE_ISSUED', created.id);
      return created;
    });
    await this.prisma.auditLog.create({ data: { actorId: issuerId, action: AuditAction.MEDICAL_CERTIFICATE_ISSUED, entity: 'MedicalCertificate', entityId: certificate.id } });
    return { ...certificate, certificateNumber: certificateNumber(certificate) };
  }

  async revoke(id: string, reason: string, actorId: string) {
    const certificate = await this.prisma.$transaction(async (transaction) => {
      const claimed = await transaction.medicalCertificate.updateMany({
        where: { id, status: CertificateStatus.ACTIVE },
        data: { status: CertificateStatus.REVOKED, revokedAt: new Date(), revokedById: actorId, revokedReason: reason },
      });
      if (!claimed.count) {
        const existing = await transaction.medicalCertificate.findUnique({ where: { id }, select: { id: true } });
        if (!existing) throw new NotFoundException('Certificate not found.');
        throw new ConflictException('Only active certificates can be revoked.');
      }
      const revoked = await transaction.medicalCertificate.findUniqueOrThrow({ where: { id }, include: certificateInclude });
      if (revoked.sentAt) {
        const recipient = await transaction.user.findFirst({ where: { patientId: revoked.patientId, status: 'ACTIVE', deletedAt: null }, select: { id: true } });
        if (recipient) {
          await transaction.notification.create({ data: {
            userId: recipient.id,
            title: 'Medical certificate revoked',
            body: 'A certificate issued to you was revoked by the clinic. Contact the clinic for details.',
            type: NotificationType.OTHER,
            metadata: { href: '/my-certificates', entityId: revoked.id, event: 'MEDICAL_CERTIFICATE_REVOKED' },
          } });
        }
      }
      return revoked;
    });
    await this.prisma.auditLog.create({ data: { actorId, action: AuditAction.MEDICAL_CERTIFICATE_REVOKED, entity: 'MedicalCertificate', entityId: id, metadata: { reason } } });
    return { ...certificate, certificateNumber: certificateNumber(certificate) };
  }

  async send(id: string, senderId: string) {
    const certificate = await this.prisma.medicalCertificate.findUnique({
      where: { id },
      include: { patient: { include: { user: { select: { id: true, status: true, deletedAt: true } } } } },
    });
    if (!certificate) throw new NotFoundException('Certificate not found.');
    if (certificate.sentAt) throw new ConflictException('Certificate has already been sent to the patient.');
    if (certificate.status !== CertificateStatus.ACTIVE) throw new ConflictException('Only active certificates can be sent to the patient.');
    const recipient = certificate.patient.user;
    if (!recipient || recipient.status !== 'ACTIVE' || recipient.deletedAt) {
      throw new BadRequestException('The patient does not have an active linked portal account.');
    }
    const sentAt = new Date();
    const sent = await this.prisma.$transaction(async (transaction) => {
      const claimed = await transaction.medicalCertificate.updateMany({
        where: { id, sentAt: null }, data: { sentAt, sentById: senderId },
      });
      if (!claimed.count) throw new ConflictException('Certificate has already been sent to the patient.');
      await transaction.auditLog.create({ data: { actorId: senderId, action: AuditAction.MEDICAL_CERTIFICATE_SENT, entity: 'MedicalCertificate', entityId: id } });
      await transaction.notification.create({ data: {
        userId: recipient.id,
        title: 'Medical certificate available',
        body: 'Your certificate is now available in your portal.',
        type: NotificationType.OTHER,
        metadata: { href: '/my-certificates', entityId: certificate.id, event: 'MEDICAL_CERTIFICATE_SENT' },
      } });
      return transaction.medicalCertificate.findUniqueOrThrow({
        where: { id }, include: certificateInclude,
      });
    });
    return { ...sent, certificateNumber: certificateNumber(sent) };
  }
}
