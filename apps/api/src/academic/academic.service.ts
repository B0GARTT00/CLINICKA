import { DuplicateRecordException } from '../common/filters/duplicate-record.exception';
import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { Prisma, AuditAction } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { CreateAcademicYearDto, CreateSemesterDto } from './dto';

@Injectable()
export class AcademicService {
  constructor(private readonly prisma: PrismaService) {}

  list() {
    return this.prisma.academicYear.findMany({ include: { semesters: true, _count: { select: { requirements: true, clearances: true } } }, orderBy: { startsAt: 'desc' } });
  }

  async activePeriod() {
    const activeYears = await this.prisma.academicYear.findMany({
      where: { isActive: true },
      take: 2,
    });
    if (activeYears.length > 1) throw new ConflictException('Multiple active academic years are configured.');
    const activeSemesters = await this.prisma.semester.findMany({
      where: { isActive: true },
      take: 2,
    });
    if (activeSemesters.length > 1) throw new ConflictException('Multiple active semesters are configured.');
    const year = activeYears[0];
    if (!year) {
      if (activeSemesters.length) throw new ConflictException('An active semester has no active academic year.');
      return { academicYear: null, semester: null };
    }
    const semester = activeSemesters[0];
    if (semester && semester.academicYearId !== year.id) {
      throw new ConflictException('The active semester does not belong to the active academic year.');
    }
    return {
      academicYear: { id: year.id, label: year.label },
      semester: semester ? { id: semester.id, label: semester.label } : null,
    };
  }

  async createYear(dto: CreateAcademicYearDto, actorId: string) {
    const startsAt = new Date(dto.startsAt);
    const endsAt = new Date(dto.endsAt);
    this.assertRange(startsAt, endsAt, 'Academic year');

    const overlap = await this.prisma.academicYear.findFirst({
      where: { startsAt: { lte: endsAt }, endsAt: { gte: startsAt } },
      select: { id: true },
    });
    if (overlap) throw new ConflictException('Academic year dates overlap an existing academic year.');

    try {
      const year = await this.prisma.academicYear.create({ data: { ...dto, startsAt, endsAt } });
      await this.audit(actorId, AuditAction.ACADEMIC_YEAR_CREATED, 'AcademicYear', year.id);
      return year;
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') throw new DuplicateRecordException('Academic year already exists.');
      throw error;
    }
  }

  async createSemester(dto: CreateSemesterDto, actorId: string) {
    const startsAt = new Date(dto.startsAt);
    const endsAt = new Date(dto.endsAt);
    this.assertRange(startsAt, endsAt, 'Semester');

    const year = await this.prisma.academicYear.findUnique({ where: { id: dto.academicYearId } });
    if (!year) throw new NotFoundException('Academic year not found.');
    if (year.archiveStatus === 'ARCHIVED') throw new ConflictException('Semesters cannot be added to an archived academic year.');
    if (startsAt < year.startsAt || endsAt > year.endsAt) {
      throw new BadRequestException('Semester dates must fall within the selected academic year.');
    }

    const overlap = await this.prisma.semester.findFirst({
      where: { academicYearId: dto.academicYearId, startsAt: { lte: endsAt }, endsAt: { gte: startsAt } },
      select: { id: true },
    });
    if (overlap) throw new ConflictException('Semester dates overlap another semester in this academic year.');

    try {
      const semester = await this.prisma.semester.create({ data: { ...dto, startsAt, endsAt } });
      await this.audit(actorId, AuditAction.SEMESTER_CREATED, 'Semester', semester.id);
      return semester;
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
        throw new DuplicateRecordException('This semester term already exists in the selected academic year.');
      }
      throw error;
    }
  }

  async activateYear(id: string) {
    const year = await this.prisma.academicYear.findUnique({ where: { id }, select: { id: true, archiveStatus: true } });
    if (!year) throw new NotFoundException('Academic year not found.');
    if (year.archiveStatus === 'ARCHIVED') throw new ConflictException('Archived academic years cannot be activated.');

    return this.prisma.$transaction(async (tx) => {
      const current = await tx.academicYear.findUnique({ where: { id }, select: { archiveStatus: true } });
      if (!current) throw new NotFoundException('Academic year not found.');
      if (current.archiveStatus === 'ARCHIVED') throw new ConflictException('Archived academic years cannot be activated.');
      await tx.semester.updateMany({ data: { isActive: false, activeKey: null } });
      await tx.academicYear.updateMany({ data: { isActive: false, activeKey: null } });
      return tx.academicYear.update({ where: { id }, data: { isActive: true, activeKey: 1 } });
    });
  }

  async activateSemester(id: string) {
    const semester = await this.prisma.semester.findUnique({ where: { id }, select: { id: true, academicYearId: true, archiveStatus: true } });
    if (!semester) throw new NotFoundException('Semester not found.');
    if (semester.archiveStatus === 'ARCHIVED') throw new ConflictException('Archived semesters cannot be activated.');

    const year = await this.prisma.academicYear.findUnique({ where: { id: semester.academicYearId }, select: { archiveStatus: true } });
    if (year?.archiveStatus === 'ARCHIVED') throw new ConflictException('Semesters in archived academic years cannot be activated.');

    return this.prisma.$transaction(async (tx) => {
      const current = await tx.semester.findUnique({ where: { id }, select: { academicYearId: true, archiveStatus: true } });
      if (!current) throw new NotFoundException('Semester not found.');
      if (current.archiveStatus === 'ARCHIVED') throw new ConflictException('Archived semesters cannot be activated.');
      const currentYear = await tx.academicYear.findUnique({ where: { id: current.academicYearId }, select: { archiveStatus: true } });
      if (currentYear?.archiveStatus === 'ARCHIVED') throw new ConflictException('Semesters in archived academic years cannot be activated.');
      await tx.semester.updateMany({ data: { isActive: false, activeKey: null } });
      await tx.academicYear.updateMany({ data: { isActive: false, activeKey: null } });
      await tx.academicYear.update({ where: { id: semester.academicYearId }, data: { isActive: true, activeKey: 1 } });
      return tx.semester.update({ where: { id }, data: { isActive: true, activeKey: 1 } });
    });
  }

  async archiveYear(id: string, actorId: string) {
    const archived = await this.prisma.$transaction(async (tx) => {
      const year = await tx.academicYear.findUnique({ where: { id }, select: { id: true, isActive: true } });
      if (!year) throw new NotFoundException('Academic year not found.');
      if (year.isActive) throw new ConflictException('Activate another academic year before archiving this one.');
      await tx.semester.updateMany({
        where: { academicYearId: id },
        data: { isActive: false, activeKey: null, archiveStatus: 'ARCHIVED' },
      });
      return tx.academicYear.update({
        where: { id },
        data: { isActive: false, activeKey: null, archiveStatus: 'ARCHIVED' },
      });
    });
    await this.audit(actorId, AuditAction.ARCHIVE, 'AcademicYear', id);
    return archived;
  }

  async archiveSemester(id: string, actorId: string) {
    const archived = await this.prisma.$transaction(async (tx) => {
      const semester = await tx.semester.findUnique({ where: { id }, select: { id: true, isActive: true } });
      if (!semester) throw new NotFoundException('Semester not found.');
      if (semester.isActive) throw new ConflictException('Activate another semester before archiving this one.');
      return tx.semester.update({
        where: { id },
        data: { isActive: false, activeKey: null, archiveStatus: 'ARCHIVED' },
      });
    });
    await this.audit(actorId, AuditAction.ARCHIVE, 'Semester', id);
    return archived;
  }

  private assertRange(startsAt: Date, endsAt: Date, label: string) {
    if (!Number.isFinite(startsAt.getTime()) || !Number.isFinite(endsAt.getTime()) || startsAt >= endsAt) {
      throw new BadRequestException(`${label} start date must be before its end date.`);
    }
  }

  private audit(actorId: string, action: AuditAction, entity: string, entityId: string) {
    return this.prisma.auditLog.create({ data: { actorId, action, entity, entityId } });
  }
}
