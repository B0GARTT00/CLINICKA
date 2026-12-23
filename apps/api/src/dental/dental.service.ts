import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { AuditAction, Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { CreateDentalRecordDto } from './dto';

const patientSummary = { id: true, firstName: true, lastName: true, patientNumber: true } as const;
const activePatient = { deletedAt: null, archiveStatus: 'ACTIVE' } as const;
const dashboardLimit = 12;

@Injectable()
export class DentalService {
  constructor(private readonly prisma: PrismaService) {}

  async dashboard(dentistId: string, now = new Date()) {
    const today = new Date(now.getTime() + 8 * 3_600_000).toISOString().slice(0, 10);
    const startOfToday = new Date(`${today}T00:00:00+08:00`);
    const dentalCertificateScope: Prisma.MedicalCertificateWhereInput = {
      patient: activePatient,
      formMetadata: { path: '$.specialty', equals: 'DENTAL' },
      OR: [
        { issuedById: dentistId },
        { patient: { appointments: { some: { assignedToId: dentistId, status: { notIn: ['CANCELLED', 'RESCHEDULED', 'NO_SHOW'] } } } } },
        { patient: { dentalRecords: { some: { recordedById: dentistId } } } },
      ],
    };
    const [appointments, records, certificates, certificateFollowUps, patientsWithFollowUps] = await Promise.all([
      this.prisma.appointment.findMany({
        where: { assignedToId: dentistId, patient: activePatient, scheduledAt: { gte: startOfToday },
          status: { in: ['PENDING', 'APPROVED', 'CONFIRMED', 'CHECKED_IN'] } },
        select: { id: true, scheduledAt: true, purpose: true, status: true, patient: { select: patientSummary } },
        orderBy: [{ scheduledAt: 'asc' }, { id: 'asc' }], take: dashboardLimit,
      }),
      this.prisma.dentalRecord.findMany({
        where: { patient: activePatient },
        select: {
          id: true, examinedAt: true, oralCondition: true, plaqueLevel: true, recommendation: true,
          fillingCount: true, extractionCount: true, hasGingivitis: true, hasPeriodontitis: true,
          needsOralProphylaxis: true, patient: { select: patientSummary },
        },
        orderBy: [{ examinedAt: 'desc' }, { createdAt: 'desc' }, { id: 'desc' }], take: dashboardLimit,
      }),
      this.prisma.medicalCertificate.findMany({
        where: dentalCertificateScope,
        select: { id: true, issuedAt: true, sentAt: true, purpose: true, type: true, patient: { select: patientSummary } },
        orderBy: [{ issuedAt: 'desc' }, { id: 'desc' }], take: dashboardLimit,
      }),
      this.prisma.medicalCertificate.findMany({
        where: { ...dentalCertificateScope, followUpAt: { gte: startOfToday } },
        select: { id: true, followUpAt: true, patient: { select: patientSummary } },
        orderBy: [{ followUpAt: 'asc' }, { id: 'asc' }], take: dashboardLimit,
      }),
      this.prisma.patient.findMany({
        where: { ...activePatient, dentalRecords: { some: {
          OR: [{ waiverDueAt: { not: null } }, { recommendation: 'DEFERRED_PENDING_TREATMENT' }],
        } } },
        select: { ...patientSummary, dentalRecords: {
          select: { id: true, recommendation: true, waiverDueAt: true },
          orderBy: [{ examinedAt: 'desc' }, { createdAt: 'desc' }, { id: 'desc' }], take: 1,
        } },
      }),
    ]);
    const followUps = patientsWithFollowUps.flatMap(({ dentalRecords: [exam], ...patient }) => {
      if (!exam || (!exam.waiverDueAt && exam.recommendation !== 'DEFERRED_PENDING_TREATMENT')) return [];
      return [{ id: exam.id, dueAt: exam.waiverDueAt, kind: exam.waiverDueAt ? 'WAIVER' : 'TREATMENT', patient }];
    });
    for (const { id, followUpAt, patient } of certificateFollowUps) {
      followUps.push({ id, dueAt: followUpAt, kind: 'CERTIFICATE', patient });
    }
    followUps.sort((first, second) =>
      (first.dueAt?.getTime() ?? Infinity) - (second.dueAt?.getTime() ?? Infinity)
      || first.patient.lastName.localeCompare(second.patient.lastName)
      || first.id.localeCompare(second.id));
    return { today, appointments, records, certificates, followUps: followUps.slice(0, dashboardLimit) };
  }

  list() {
    return this.prisma.dentalRecord.findMany({
      include: { patient: true },
      orderBy: { examinedAt: 'desc' },
      take: 100,
    });
  }

  async create(dto: CreateDentalRecordDto, actorId: string) {
    if (dto.waiverSignedAt && dto.waiverDueAt && new Date(dto.waiverDueAt) < new Date(dto.waiverSignedAt)) {
      throw new BadRequestException('Treatment due date cannot be before the waiver signing date.');
    }
    const patient = await this.prisma.patient.findFirst({
      where: { OR: [{ id: dto.patientId }, { patientNumber: dto.patientId }], deletedAt: null },
    });
    if (!patient) throw new NotFoundException('Active patient not found.');

    const { examinedAt, waiverDueAt, waiverSignedAt, toothChart, formMetadata, ...fields } = dto;
    const record = await this.prisma.dentalRecord.create({
      data: {
        ...fields,
        patientId: patient.id,
        examinedAt: new Date(examinedAt),
        waiverDueAt: waiverDueAt ? new Date(waiverDueAt) : undefined,
        waiverSignedAt: waiverSignedAt ? new Date(waiverSignedAt) : undefined,
        toothChart: toothChart as Prisma.InputJsonValue | undefined,
        formMetadata: formMetadata as Prisma.InputJsonValue | undefined,
        recordedById: actorId,
      },
      include: { patient: true },
    });
    await this.prisma.auditLog.create({
      data: { actorId, action: AuditAction.CREATE, entity: 'DentalRecord', entityId: record.id },
    });
    return record;
  }
}
