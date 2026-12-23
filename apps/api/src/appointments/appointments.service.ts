import { BadRequestException, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { AppointmentStatus, AppointmentType, AuditAction, Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import { APPOINTMENT_CAPACITY_POLICY, CapacityChecker } from './capacity/capacity-checker';
import { AppointmentStateMachine } from './state-machine/appointment-state-machine';
import { DoctorAvailabilityService, scheduleConflict } from './doctor-availability.service';
import { AppointmentRangeQueryDto, CreateAppointmentDto } from './dto';
import { notifyPatient } from '../communications/clinic-notifications';

/**
 * AppointmentsService
 *
 * Single responsibility: manage appointment lifecycle including creation,
 * status transitions, capacity validation, and check-in with visit linkage.
 *
 * All status changes flow through `AppointmentStateMachine`, which enforces
 * the canonical transition table, validates completion prerequisites, and
 * records an immutable audit entry.
 */
@Injectable()
export class AppointmentsService {
  private readonly logger = new Logger(AppointmentsService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly capacity: CapacityChecker,
    private readonly stateMachine: AppointmentStateMachine,
    private readonly availability: DoctorAvailabilityService,
  ) {}

  async create(dto: CreateAppointmentDto, actorId: string) {
    const patient = await this.prisma.patient.findFirst({
      where: { deletedAt: null, OR: [{ id: dto.patientId }, { patientNumber: dto.patientId }] },
    });
    if (!patient) throw new NotFoundException('Active patient not found.');

    const scheduledAt = new Date(dto.scheduledAt);
    const type = dto.type ?? AppointmentType.CONSULTATION;
    const policy = APPOINTMENT_CAPACITY_POLICY[type];
    const durationMins = dto.durationMins ?? policy.defaultDurationMins;

    const appointment = await this.prisma.$transaction(async (transaction) => {
      await this.availability.validateBooking(dto.assignedToId, scheduledAt, durationMins, transaction);
      await this.capacity.validate(dto.assignedToId, scheduledAt, durationMins, {
        patientId: patient.id,
        maxConcurrent: policy.maxConcurrent,
        client: transaction,
      });
      return transaction.appointment.create({
        data: {
          patientId: patient.id,
          scheduledAt,
          durationMins,
          purpose: dto.purpose,
          type,
          priority: dto.priority ?? 'ROUTINE',
          notes: dto.notes,
          assignedToId: dto.assignedToId,
        },
        include: { patient: true, assignedTo: { select: { id: true, displayName: true } } },
      });
    }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable }).catch(scheduleConflict);

    await this.audit.record(actorId, AuditAction.APPOINTMENT_CREATED, 'Appointment', appointment.id);
    return appointment;
  }

  upcoming(doctorId?: string, range: AppointmentRangeQueryDto = {}) {
    const hasRange = Boolean(range.from || range.to);
    if (hasRange && (!range.from || !range.to)) {
      throw new BadRequestException('Provide both the start and end dates.');
    }
    const start = range.from ? new Date(`${range.from}T00:00:00+08:00`) : new Date();
    const end = range.to ? new Date(new Date(`${range.to}T00:00:00+08:00`).getTime() + 24 * 60 * 60 * 1000) : undefined;
    if (end && (start >= end || end.getTime() - start.getTime() > 31 * 24 * 60 * 60 * 1000)) {
      throw new BadRequestException('Choose an ordered appointment date range of at most 31 days.');
    }
    return this.prisma.appointment.findMany({
      where: {
        ...(end ? { scheduledAt: { gte: start, lt: end } } : { scheduledAt: { gte: start } }),
        ...(doctorId ? { assignedToId: doctorId } : {}),
        ...(range.includeHistory
          ? {}
          : { status: { notIn: [AppointmentStatus.CANCELLED, AppointmentStatus.NO_SHOW, AppointmentStatus.COMPLETED, AppointmentStatus.RESCHEDULED] } }),
      },
      include: {
        patient: true,
        assignedTo: { select: { id: true, displayName: true } },
        visits: { select: { id: true, visitDate: true, status: true } },
      },
      orderBy: { scheduledAt: 'asc' },
      take: end ? 500 : 100,
    });
  }

  /** Today's complete appointment handoff, including linked visit outcomes. */
  today(doctorId?: string) {
    const date = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Manila' }).format(new Date());
    return this.upcoming(doctorId, { from: date, to: date, includeHistory: true });
  }

  async updateStatus(id: string, status: AppointmentStatus, actorId: string) {
    if (status === AppointmentStatus.CHECKED_IN) {
      return this.stateMachine.checkIn(id, actorId);
    }
    if (status === AppointmentStatus.RESCHEDULED) {
      throw new BadRequestException('Use the reschedule operation to reschedule an appointment.');
    }
    return this.stateMachine.transition(id, status, actorId);
  }

  /**
   * Check in an appointment, creating a linked visit record atomically.
   *
   * This is the most complex operation because it must:
   *   1. Validate the appointment is in a check-in-able status.
   *   2. Ensure no existing visit has been created for this appointment.
   *   3. Create the visit record.
   *   4. Transition the appointment to CHECKED_IN.
   *   5. Audit both the visit creation and the status transition.
   */
  async checkIn(id: string, actorId: string, doctorId?: string) {
    if (doctorId) {
      const appointment = await this.prisma.appointment.findFirst({ where: { id, assignedToId: doctorId }, select: { id: true } });
      if (!appointment) throw new NotFoundException('Appointment not found.');
    }
    // Returning the existing link makes the handoff safe to retry: a nurse can
    // always open the visit created by an earlier check-in instead of receiving
    // a duplicate-visit error.
    const existingVisit = await this.prisma.clinicVisit.findFirst({
      where: { appointmentId: id },
      select: { id: true },
    });
    if (existingVisit) {
      const appointment = await this.prisma.appointment.findUnique({ where: { id }, select: { id: true, status: true } });
      if (!appointment) throw new NotFoundException('Appointment not found.');
      return { appointment, visit: existingVisit, previousStatus: appointment.status, timestamp: new Date() };
    }
    return this.stateMachine.checkIn(id, actorId);
  }

  /**
   * Reschedule an appointment to a new time slot.
   *
   * Compound operation:
   *   1. Validate original appointment is reschedulable.
   *   2. Validate capacity for the new time slot.
   *   3. Create new appointment with status PENDING or APPROVED.
   *   4. Mark original appointment as RESCHEDULED (terminal).
   *   5. Link via rescheduledFromId / rescheduledToId.
   */
  async reschedule(
    id: string,
    dto: { scheduledAt: string; durationMins?: number; reason?: string; assignedToId?: string },
    actorId: string,
  ) {
    const appointment = await this.prisma.appointment.findUnique({ where: { id } });
    if (!appointment) throw new NotFoundException('Appointment not found.');

    // Validate reschedulable status
    if (appointment.status === AppointmentStatus.RESCHEDULED) {
      throw new BadRequestException('Appointment has already been rescheduled.');
    }
    if (appointment.status === AppointmentStatus.CANCELLED) {
      throw new BadRequestException('Cannot reschedule a cancelled appointment.');
    }
    if (appointment.status === AppointmentStatus.COMPLETED) {
      throw new BadRequestException('Cannot reschedule a completed appointment.');
    }
    if (appointment.status === AppointmentStatus.NO_SHOW) {
      throw new BadRequestException('Cannot reschedule a no-show appointment.');
    }

    if (appointment.status === AppointmentStatus.CHECKED_IN) throw new BadRequestException('Cannot reschedule a checked-in appointment.');

    const newScheduledAt = new Date(dto.scheduledAt);
    const newDuration = dto.durationMins ?? appointment.durationMins;
    const assignedToId = dto.assignedToId || appointment.assignedToId || undefined;
    const policy = APPOINTMENT_CAPACITY_POLICY[appointment.type];

    // Validate capacity for new slot (exclude original appointment)
    // Atomic: validate the slot, create the replacement, and retire the original.
    const { newAppointment, updatedOriginal } = await this.prisma.$transaction(async (transaction) => {
      await this.availability.validateBooking(assignedToId, newScheduledAt, newDuration, transaction);
      await this.capacity.validate(
        assignedToId,
        newScheduledAt,
        newDuration,
        {
          excludeAppointmentId: id,
          patientId: appointment.patientId,
          maxConcurrent: policy.maxConcurrent,
          client: transaction,
        },
      );
      const newAppointment = await transaction.appointment.create({
        data: {
          patientId: appointment.patientId,
          scheduledAt: newScheduledAt,
          durationMins: newDuration,
          purpose: appointment.purpose,
          type: appointment.type,
          priority: appointment.priority,
          notes: dto.reason ? `Rescheduled: ${dto.reason}` : appointment.notes,
          assignedToId,
          rescheduledFromId: id,
        },
        include: { patient: true, assignedTo: { select: { id: true, displayName: true } } },
      });
      const updatedOriginal = await transaction.appointment.update({
        where: { id, status: appointment.status },
        data: { status: AppointmentStatus.RESCHEDULED },
      });
      await notifyPatient(transaction, appointment.patientId, 'APPOINTMENT_RESCHEDULED', newAppointment.id, newScheduledAt);
      return { newAppointment, updatedOriginal };
    }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable }).catch(scheduleConflict);

    // Audit both
    await this.audit.record(actorId, AuditAction.APPOINTMENT_STATUS_RESCHEDULED, 'Appointment', id);
    await this.audit.record(actorId, AuditAction.APPOINTMENT_CREATED, 'Appointment', newAppointment.id);

    return { newAppointment, originalAppointment: updatedOriginal };
  }

  async cancel(id: string, reason: string | undefined, actorId: string) {
    const appointment = await this.prisma.appointment.findUnique({ where: { id } });
    if (!appointment) throw new NotFoundException('Appointment not found.');

    if (appointment.status === AppointmentStatus.CANCELLED) {
      throw new BadRequestException('Appointment is already cancelled.');
    }
    if (appointment.status === AppointmentStatus.COMPLETED) {
      throw new BadRequestException('Cannot cancel a completed appointment.');
    }
    if (appointment.status === AppointmentStatus.NO_SHOW) {
      throw new BadRequestException('Cannot cancel a no-show appointment.');
    }
    if (appointment.status === AppointmentStatus.CHECKED_IN) {
      throw new BadRequestException('Cannot reschedule a checked-in appointment.');
    }
    if (appointment.status === AppointmentStatus.RESCHEDULED) {
      throw new BadRequestException('Cannot cancel a rescheduled appointment.');
    }

    return this.stateMachine.transition(id, AppointmentStatus.CANCELLED, actorId, { cancellationReason: reason });
  }

  async markNoShow(id: string, actorId: string) {
    return this.stateMachine.transition(id, AppointmentStatus.NO_SHOW, actorId);
  }

  async complete(id: string, actorId: string) {
    return this.stateMachine.transition(id, AppointmentStatus.COMPLETED, actorId);
  }
}
