import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { AuditAction, Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { CreateRequirementDto, UpdateRequirementDto } from './dto';
import { matchesRequirement } from './applicability';

@Injectable()
export class RequirementsService {
  constructor(private readonly prisma: PrismaService) {}

  async listRequirements(patientId?: string) {
    const requirements = await this.prisma.healthRequirement.findMany({
      where: { archiveStatus: 'ACTIVE' },
      include: { academicYear: true, semester: true, _count: { select: { submissions: true } } },
      orderBy: { createdAt: 'desc' },
    });
    if (!patientId) return requirements;
    const patient = await this.prisma.patient.findUnique({ where: { id: patientId }, include: { studentProfile: true } });
    if (!patient) return [];
    return requirements.filter(requirement => matchesRequirement(requirement, patient));
  }

  async createRequirement(dto: CreateRequirementDto, actorId: string) {
    const normalized = await this.validatePeriodAndDeadline(dto);
    const requirement = await this.prisma.healthRequirement.create({ data: normalized });
    await this.audit(actorId, AuditAction.REQUIREMENT_CREATED, requirement.id);
    return requirement;
  }

  async updateRequirement(id: string, dto: UpdateRequirementDto, actorId: string) {
    const current = await this.prisma.healthRequirement.findUnique({ where: { id } });
    if (!current) throw new NotFoundException('Health requirement not found.');
    const merged = {
      name: dto.name ?? current.name,
      description: dto.description ?? current.description ?? undefined,
      applicableTo: dto.applicableTo ?? current.applicableTo,
      academicYearId: dto.academicYearId ?? current.academicYearId,
      semesterId: dto.semesterId !== undefined ? dto.semesterId || undefined : current.semesterId ?? undefined,
      deadline: dto.deadline !== undefined ? dto.deadline || undefined : current.deadline ? current.deadline.toISOString() : undefined,
      departmentIds: dto.departmentIds ?? (current.departmentIds as string[] | null) ?? undefined,
      programIds: dto.programIds ?? (current.programIds as string[] | null) ?? undefined,
      yearLevels: dto.yearLevels ?? (current.yearLevels as number[] | null) ?? undefined,
    };
    const normalized = await this.validatePeriodAndDeadline(merged);
    const requirement = await this.prisma.healthRequirement.update({ where: { id }, data: { ...normalized, semesterId: normalized.semesterId ?? null, deadline: normalized.deadline ?? null } });
    await this.audit(actorId, AuditAction.UPDATE, requirement.id);
    return requirement;
  }

  private async validatePeriodAndDeadline(dto: CreateRequirementDto) {
    if (!dto.name.trim()) throw new BadRequestException('Requirement name is required.');
    const academicYear = await this.prisma.academicYear.findUnique({ where: { id: dto.academicYearId } });
    if (!academicYear) throw new NotFoundException('Academic year not found.');

    const semester = dto.semesterId
      ? await this.prisma.semester.findUnique({ where: { id: dto.semesterId } })
      : null;
    if (dto.semesterId && !semester) throw new NotFoundException('Semester not found.');
    if (semester && semester.academicYearId !== dto.academicYearId) {
      throw new BadRequestException('Semester does not belong to the selected academic year.');
    }

    const deadline = dto.deadline ? new Date(dto.deadline) : undefined;
    const periodStart = semester?.startsAt ?? academicYear.startsAt;
    const periodEnd = semester?.endsAt ?? academicYear.endsAt;
    if (deadline && (deadline < periodStart || deadline > periodEnd)) {
      throw new BadRequestException('Requirement deadline must fall within its academic period.');
    }

    return {
      ...dto,
      name: dto.name.trim(),
      deadline,
      departmentIds: dto.departmentIds as Prisma.InputJsonValue | undefined,
      programIds: dto.programIds as Prisma.InputJsonValue | undefined,
      yearLevels: dto.yearLevels as Prisma.InputJsonValue | undefined,
    };
  }

  private audit(actorId: string, action: AuditAction, entityId: string) {
    return this.prisma.auditLog.create({ data: { actorId, action, entity: 'Requirement', entityId } });
  }
}
