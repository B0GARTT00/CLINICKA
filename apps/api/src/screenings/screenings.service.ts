import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { AuditAction } from '@prisma/client';
import { CreateScreeningDto, CreateVaccinationDto, UpdateVaccinationDto } from './dto';

@Injectable()
export class ScreeningsService {
  constructor(private readonly prisma: PrismaService) {}

  listVaccinations() {
    return this.prisma.vaccinationRecord.findMany({ include: { patient: true }, orderBy: { receivedAt: 'desc' }, take: 100 });
  }

  listScreenings() {
    return this.prisma.healthScreening.findMany({ include: { patient: true }, orderBy: { screenedAt: 'desc' }, take: 100 });
  }

  async getVaccinationStatus(patientId: string) {
    const patient = await this.findPatient(patientId);
    const schedules = await this.prisma.hepatitisVaccineSchedule.findMany({
      where: { active: true, OR: [{ patientId: patient.id }, { patientId: null }] },
      orderBy: { patientId: 'desc' },
    });
    const schedule = schedules[0];
    const records = await this.prisma.vaccinationRecord.findMany({
      where: { patientId: patient.id, vaccineType: { startsWith: 'HEPATITIS' } },
      orderBy: [{ doseNumber: 'desc' }, { receivedAt: 'desc' }],
    });
    const completedDoses = new Set(records.map((record) => record.doseNumber).filter((dose): dose is number => dose !== null));
    const requiredDoses = schedule?.doseCount ?? 0;
    const nextDoseNumber = schedule
      ? Array.from({ length: schedule.doseCount }, (_, index) => index + 1).find((dose) => !completedDoses.has(dose)) ?? null
      : null;
    return {
      patientId: patient.id,
      status: !schedule ? 'INCOMPLETE' : completedDoses.size >= requiredDoses ? 'COMPLETE' : records.length ? 'PENDING' : 'INCOMPLETE',
      lastAdministered: records[0] ?? null,
      nextDoseNumber,
      schedule: schedule ? { id: schedule.id, name: schedule.name, vaccineType: schedule.vaccineType, doseCount: schedule.doseCount, intervals: schedule.intervals } : null,
      history: records,
    };
  }

  async createVaccination(dto: CreateVaccinationDto, actorId: string) {
    const patient = await this.findPatient(dto.patientId);
    const record = await this.prisma.vaccinationRecord.create({
      data: {
        ...dto,
        patientId: patient.id,
        receivedAt: new Date(dto.receivedAt),
        nextDueAt: dto.nextDueAt ? new Date(dto.nextDueAt) : undefined,
        historyRecordedById: actorId,
      },
      include: { patient: true },
    });
    await this.audit(actorId, AuditAction.VACCINATION_RECORDED, record.id);
    return record;
  }

  async updateVaccination(id: string, dto: UpdateVaccinationDto, actorId: string) {
    const existing = await this.prisma.vaccinationRecord.findUnique({ where: { id } });
    if (!existing) throw new NotFoundException('Vaccination record not found.');
    const record = await this.prisma.vaccinationRecord.update({
      where: { id },
      data: {
        vaccineName: dto.vaccineName,
        dose: dto.dose,
        vaccineType: dto.vaccineType,
        doseNumber: dto.doseNumber,
        receivedAt: new Date(dto.receivedAt),
        nextDueAt: dto.nextDueAt ? new Date(dto.nextDueAt) : null,
        manufacturer: dto.manufacturer,
        lotNumber: dto.lotNumber,
        sourceProvider: dto.sourceProvider,
      },
      include: { patient: true },
    });
    await this.prisma.auditLog.create({
      data: { actorId, action: AuditAction.UPDATE, entity: 'VaccinationRecord', entityId: id, oldValue: existing, newValue: record },
    });
    return record;
  }

  async createScreening(dto: CreateScreeningDto, actorId: string) {
    const patient = await this.findPatient(dto.patientId);
    const record = await this.prisma.healthScreening.create({
      data: { ...dto, patientId: patient.id, screenedAt: new Date(dto.screenedAt), screenedById: actorId },
      include: { patient: true },
    });
    await this.audit(actorId, AuditAction.HEALTH_SCREENING_RECORDED, record.id);
    return record;
  }

  private async findPatient(patientId: string) {
    const patient = await this.prisma.patient.findFirst({ where: { OR: [{ id: patientId }, { patientNumber: patientId }], deletedAt: null } });
    if (!patient) throw new NotFoundException('Active patient not found.');
    return patient;
  }

  private audit(actorId: string, action: AuditAction, entityId: string) {
    return this.prisma.auditLog.create({ data: { actorId, action, entity: 'HealthRecord', entityId } });
  }
}
