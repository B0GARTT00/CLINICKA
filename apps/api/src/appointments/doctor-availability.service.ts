import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import { CreateClinicClosureDto, CreateDoctorAvailabilityDto, DoctorAvailabilityQueryDto, DoctorScheduleRangeQueryDto } from './dto';

const MINUTE = 60_000;
const DAY = 24 * 60 * MINUTE;
const ACTIVE_STATUSES = ['PENDING', 'APPROVED', 'CONFIRMED', 'CHECKED_IN'] as const;
const localDate = (value: Date) => new Date(value.getTime() + 8 * 60 * MINUTE).toISOString().slice(0, 10);
export function scheduleConflict(error: unknown): never {
  if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2034') {
    throw new ConflictException('The schedule changed while saving. Refresh available times and try again.');
  }
  throw error;
}
export const overlaps = (start: Date, end: Date, other: { scheduledAt: Date; durationMins: number }) => start < new Date(other.scheduledAt.getTime() + other.durationMins * MINUTE) && other.scheduledAt < end;

function dateOrdinal(date: string) {
  const [year, month, day] = date.split('-').map(Number);
  return Date.UTC(year, month - 1, day) / DAY;
}

function dateStrings(from: string, to: string) {
  const dates: string[] = [];
  for (let day = dateOrdinal(from); day <= dateOrdinal(to); day += 1) {
    dates.push(new Date(day * DAY).toISOString().slice(0, 10));
  }
  return dates;
}

function localTime(value: Date) {
  return value.toLocaleTimeString('en-GB', { timeZone: 'Asia/Manila', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
}

function occurrenceFor(schedule: { startsAt: Date; endsAt: Date; recursWeekly?: boolean; recurrenceEndsAt?: Date | null }, date: string) {
  const firstDate = localDate(schedule.startsAt);
  const weeks = (dateOrdinal(date) - dateOrdinal(firstDate)) / 7;
  if (weeks < 0 || (schedule.recursWeekly ? !Number.isInteger(weeks) : weeks !== 0)) return null;
  if (schedule.recurrenceEndsAt && date > localDate(schedule.recurrenceEndsAt)) return null;
  const offset = schedule.recursWeekly ? weeks * 7 * DAY : 0;
  return { startsAt: new Date(schedule.startsAt.getTime() + offset), endsAt: new Date(schedule.endsAt.getTime() + offset) };
}

function definitionsOverlap(
  first: { startsAt: Date; endsAt: Date; recursWeekly?: boolean; recurrenceEndsAt?: Date | null },
  second: { startsAt: Date; endsAt: Date; recursWeekly?: boolean; recurrenceEndsAt?: Date | null },
) {
  if (first.recursWeekly && second.recursWeekly) {
    const firstDate = localDate(first.startsAt);
    const secondDate = localDate(second.startsAt);
    if (dateOrdinal(firstDate) % 7 !== dateOrdinal(secondDate) % 7) return false;
    const firstLast = first.recurrenceEndsAt ? localDate(first.recurrenceEndsAt) : '9999-12-31';
    const secondLast = second.recurrenceEndsAt ? localDate(second.recurrenceEndsAt) : '9999-12-31';
    if (firstDate > secondLast || secondDate > firstLast) return false;
    return localTime(first.startsAt) < localTime(second.endsAt) && localTime(second.startsAt) < localTime(first.endsAt);
  }
  if (first.recursWeekly) {
    const occurrence = occurrenceFor(first, localDate(second.startsAt));
    return Boolean(occurrence && overlaps(occurrence.startsAt, occurrence.endsAt, { scheduledAt: second.startsAt, durationMins: (second.endsAt.getTime() - second.startsAt.getTime()) / MINUTE }));
  }
  if (second.recursWeekly) {
    const occurrence = occurrenceFor(second, localDate(first.startsAt));
    return Boolean(occurrence && overlaps(occurrence.startsAt, occurrence.endsAt, { scheduledAt: first.startsAt, durationMins: (first.endsAt.getTime() - first.startsAt.getTime()) / MINUTE }));
  }
  return first.startsAt < second.endsAt && second.startsAt < first.endsAt;
}

// Slots start every 15 minutes relative to the configured session start. The
// complete appointment must fit in a single session; breaks are separate rows.
export function availableStarts(
  window: { startsAt: Date; endsAt: Date },
  durationMins: number,
  bookings: { scheduledAt: Date; durationMins: number }[],
  now = Date.now(),
  closures: { startsAt: Date; endsAt: Date }[] = [],
) {
  const slots: string[] = [];
  for (let time = window.startsAt.getTime(); time + durationMins * MINUTE <= window.endsAt.getTime(); time += 15 * MINUTE) {
    if (time <= now) continue;
    const start = new Date(time), end = new Date(time + durationMins * MINUTE);
    if (!bookings.some(booking => overlaps(start, end, booking)) && !closures.some(closure => start < closure.endsAt && end > closure.startsAt)) slots.push(start.toISOString());
  }
  return slots;
}

@Injectable()
export class DoctorAvailabilityService {
  constructor(private readonly prisma: PrismaService, private readonly audit: AuditService) {}

  doctors() {
    return this.prisma.user.findMany({ where: { status: 'ACTIVE', deletedAt: null, roles: { some: { role: { name: { in: ['DOCTOR', 'DENTIST'] } } } } }, select: { id: true, displayName: true }, orderBy: { displayName: 'asc' } });
  }

  private async assertDoctor(id: string, client: Prisma.TransactionClient = this.prisma) {
    const doctor = await client.user.findFirst({ where: { id, status: 'ACTIVE', deletedAt: null, roles: { some: { role: { name: { in: ['DOCTOR', 'DENTIST'] } } } } }, select: { id: true } });
    if (!doctor) throw new NotFoundException('Active doctor not found.');
    return doctor;
  }

  listSessions(query: DoctorScheduleRangeQueryDto = {}, callerDoctorId?: string) {
    if (Boolean(query.from) !== Boolean(query.to)) throw new BadRequestException('Provide both the start and end dates.');
    const from = query.from ? new Date(`${query.from}T00:00:00+08:00`) : undefined;
    const to = query.to ? new Date(new Date(`${query.to}T00:00:00+08:00`).getTime() + DAY) : undefined;
    if (from && to && (from >= to || to.getTime() - from.getTime() > 31 * DAY)) {
      throw new BadRequestException('Choose an ordered schedule date range of at most 31 days.');
    }
    return this.prisma.doctorAvailability.findMany({
      where: {
        ...(callerDoctorId ? { doctorId: callerDoctorId } : query.doctorId ? { doctorId: query.doctorId } : {}),
        doctor: { status: 'ACTIVE', deletedAt: null, roles: { some: { role: { name: { in: ['DOCTOR', 'DENTIST'] } } } } },
        ...(from && to ? {
          startsAt: { lt: to },
          OR: [
            { recursWeekly: false, endsAt: { gt: from } },
            { recursWeekly: true, OR: [{ recurrenceEndsAt: null }, { recurrenceEndsAt: { gte: from } }] },
          ],
        } : {}),
      },
      include: { doctor: { select: { id: true, displayName: true } } },
      orderBy: [{ startsAt: 'asc' }, { doctorId: 'asc' }],
    });
  }

  private parseSession(dto: CreateDoctorAvailabilityDto) {
    const startsAt = new Date(dto.startsAt);
    const endsAt = new Date(dto.endsAt);
    const recursWeekly = dto.recursWeekly ?? false;
    const recurrenceEndsAt = dto.recurrenceEndsAt ? new Date(`${dto.recurrenceEndsAt}T23:59:59+08:00`) : null;
    if (!Number.isFinite(startsAt.getTime()) || !Number.isFinite(endsAt.getTime()) || startsAt.getTime() <= Date.now() || startsAt >= endsAt || localDate(startsAt) !== localDate(endsAt) || startsAt.getUTCSeconds() || endsAt.getUTCSeconds() || startsAt.getUTCMilliseconds() || endsAt.getUTCMilliseconds()) {
      throw new BadRequestException('Choose future start and end times on the same Philippine calendar date, without seconds.');
    }
    if (recurrenceEndsAt && (!recursWeekly || localDate(recurrenceEndsAt) < localDate(startsAt))) {
      throw new BadRequestException('A recurring schedule end date must be on or after its first date.');
    }
    return { doctorId: dto.doctorId, startsAt, endsAt, recursWeekly, recurrenceEndsAt };
  }

  private async assertNoScheduleConflict(tx: Prisma.TransactionClient, candidate: ReturnType<DoctorAvailabilityService['parseSession']>, excludeId?: string) {
    const existing = await tx.doctorAvailability.findMany({ where: { doctorId: candidate.doctorId, isActive: true, ...(excludeId ? { id: { not: excludeId } } : {}) } });
    if (existing.some(schedule => definitionsOverlap(candidate, schedule))) {
      throw new ConflictException('This doctor already has an overlapping schedule.');
    }
  }

  private async activeBookingsForSchedule(tx: Prisma.TransactionClient, schedule: { doctorId: string; startsAt: Date; endsAt: Date; recursWeekly?: boolean; recurrenceEndsAt?: Date | null }) {
    const bookings = await tx.appointment.findMany({
      where: {
        assignedToId: schedule.doctorId,
        status: { in: [...ACTIVE_STATUSES] },
        scheduledAt: { gte: new Date(Math.max(Date.now(), schedule.startsAt.getTime() - 240 * MINUTE)), ...(schedule.recurrenceEndsAt ? { lt: new Date(schedule.recurrenceEndsAt.getTime() + DAY) } : {}) },
      },
      select: { scheduledAt: true, durationMins: true },
    });
    return bookings.filter(booking => {
      const occurrence = occurrenceFor(schedule, localDate(booking.scheduledAt));
      return occurrence && overlaps(occurrence.startsAt, occurrence.endsAt, booking);
    });
  }

  async createSession(dto: CreateDoctorAvailabilityDto, actorId: string) {
    const candidate = this.parseSession(dto);
    return this.prisma.$transaction(async tx => {
      await this.assertDoctor(candidate.doctorId, tx);
      await tx.user.update({ where: { id: candidate.doctorId }, data: { updatedAt: new Date() } });
      await this.assertNoScheduleConflict(tx, candidate);
      const session = await tx.doctorAvailability.create({ data: candidate });
      await this.audit.record(actorId, 'CREATE', 'DoctorAvailability', session.id, {}, tx);
      return session;
    }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable }).catch(scheduleConflict);
  }

  async updateSession(id: string, dto: CreateDoctorAvailabilityDto, actorId: string) {
    const candidate = this.parseSession(dto);
    return this.prisma.$transaction(async tx => {
      const current = await tx.doctorAvailability.findUnique({ where: { id } });
      if (!current) throw new NotFoundException('Doctor schedule not found.');
      await this.assertDoctor(candidate.doctorId, tx);
      await tx.user.update({ where: { id: candidate.doctorId }, data: { updatedAt: new Date() } });
      await this.assertNoScheduleConflict(tx, candidate, id);
      const currentBookings = await this.activeBookingsForSchedule(tx, current);
      if ((currentBookings.length && candidate.doctorId !== current.doctorId) || currentBookings.some(booking => {
        const occurrence = occurrenceFor(candidate, localDate(booking.scheduledAt));
        return !occurrence || booking.scheduledAt < occurrence.startsAt || new Date(booking.scheduledAt.getTime() + booking.durationMins * MINUTE) > occurrence.endsAt;
      })) {
        throw new ConflictException('This schedule has active appointments outside the edited hours. Reschedule or cancel them first.');
      }
      const updated = await tx.doctorAvailability.update({ where: { id }, data: candidate });
      await this.audit.record(actorId, 'UPDATE', 'DoctorAvailability', id, { metadata: { startsAt: candidate.startsAt.toISOString(), endsAt: candidate.endsAt.toISOString(), recursWeekly: candidate.recursWeekly } }, tx);
      return updated;
    }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable }).catch(scheduleConflict);
  }

  async setSessionActive(id: string, isActive: boolean, actorId: string) {
    return this.prisma.$transaction(async tx => {
      const session = await tx.doctorAvailability.findUnique({ where: { id } });
      if (!session) throw new NotFoundException('Doctor schedule not found.');
      await tx.user.update({ where: { id: session.doctorId }, data: { updatedAt: new Date() } });
      if (isActive) await this.assertNoScheduleConflict(tx, session, id);
      if (!isActive) {
        const bookings = await this.activeBookingsForSchedule(tx, session);
        if (bookings.length) throw new ConflictException('This schedule has active appointments. Reschedule or cancel them before disabling it.');
      }
      const updated = await tx.doctorAvailability.update({ where: { id }, data: { isActive } });
      await this.audit.record(actorId, 'UPDATE', 'DoctorAvailability', id, { metadata: { isActive } }, tx);
      return updated;
    }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable }).catch(scheduleConflict);
  }

  async deleteSession(id: string, actorId: string) {
    return this.prisma.$transaction(async tx => {
      const session = await tx.doctorAvailability.findUnique({ where: { id } });
      if (!session) throw new NotFoundException('Doctor schedule not found.');
      const bookings = await this.activeBookingsForSchedule(tx, session);
      if (bookings.length) throw new ConflictException('This schedule has active appointments. Reschedule or cancel them before deleting it.');
      await tx.doctorAvailability.delete({ where: { id } });
      await this.audit.record(actorId, 'DELETE', 'DoctorAvailability', id, {}, tx);
      return { id };
    }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable }).catch(scheduleConflict);
  }

  private parseClosure(dto: CreateClinicClosureDto) {
    const startsAt = new Date(dto.startsAt);
    const endsAt = new Date(dto.endsAt);
    if (!Number.isFinite(startsAt.getTime()) || !Number.isFinite(endsAt.getTime()) || startsAt >= endsAt) {
      throw new BadRequestException('Choose an ordered clinic closure date range.');
    }
    const title = dto.title.trim();
    if (!title) throw new BadRequestException('Enter a holiday or closure name.');
    return { title, type: dto.type, startsAt, endsAt };
  }

  private async assertClosureCanBeSaved(tx: Prisma.TransactionClient, closure: { startsAt: Date; endsAt: Date }, excludeId?: string) {
    const conflictingClosure = await tx.clinicClosure.findFirst({
      where: { isActive: true, ...(excludeId ? { id: { not: excludeId } } : {}), startsAt: { lt: closure.endsAt }, endsAt: { gt: closure.startsAt } },
    });
    if (conflictingClosure) throw new ConflictException('This date range overlaps another active clinic closure.');
    const bookings = await tx.appointment.findMany({
      where: { status: { in: [...ACTIVE_STATUSES] }, scheduledAt: { gte: new Date(closure.startsAt.getTime() - 240 * MINUTE), lt: closure.endsAt } },
      select: { scheduledAt: true, durationMins: true },
    });
    if (bookings.some(booking => overlaps(closure.startsAt, closure.endsAt, booking))) {
      throw new ConflictException('Active appointments overlap this closure. Reschedule or cancel them before closing the clinic.');
    }
  }

  listClosures(query: DoctorScheduleRangeQueryDto = {}) {
    if (Boolean(query.from) !== Boolean(query.to)) throw new BadRequestException('Provide both the start and end dates.');
    const from = query.from ? new Date(`${query.from}T00:00:00+08:00`) : new Date();
    const to = query.to ? new Date(new Date(`${query.to}T00:00:00+08:00`).getTime() + DAY) : undefined;
    if (to && (from >= to || to.getTime() - from.getTime() > 31 * DAY)) {
      throw new BadRequestException('Choose an ordered clinic-closure date range of at most 31 days.');
    }
    return this.prisma.clinicClosure.findMany({
      where: { ...(from && to ? { startsAt: { lt: to }, endsAt: { gt: from } } : { endsAt: { gt: from } }) },
      orderBy: [{ startsAt: 'asc' }, { title: 'asc' }],
    });
  }

  async createClosure(dto: CreateClinicClosureDto, actorId: string) {
    const closure = this.parseClosure(dto);
    return this.prisma.$transaction(async tx => {
      await this.assertClosureCanBeSaved(tx, closure);
      const created = await tx.clinicClosure.create({ data: closure });
      await this.audit.record(actorId, 'CREATE', 'ClinicClosure', created.id, {}, tx);
      return created;
    }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable }).catch(scheduleConflict);
  }

  async updateClosure(id: string, dto: CreateClinicClosureDto, actorId: string) {
    const closure = this.parseClosure(dto);
    return this.prisma.$transaction(async tx => {
      if (!await tx.clinicClosure.findUnique({ where: { id } })) throw new NotFoundException('Clinic closure not found.');
      await this.assertClosureCanBeSaved(tx, closure, id);
      const updated = await tx.clinicClosure.update({ where: { id }, data: closure });
      await this.audit.record(actorId, 'UPDATE', 'ClinicClosure', id, { metadata: { title: closure.title, type: closure.type } }, tx);
      return updated;
    }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable }).catch(scheduleConflict);
  }

  async setClosureActive(id: string, isActive: boolean, actorId: string) {
    return this.prisma.$transaction(async tx => {
      const closure = await tx.clinicClosure.findUnique({ where: { id } });
      if (!closure) throw new NotFoundException('Clinic closure not found.');
      if (isActive) await this.assertClosureCanBeSaved(tx, closure, id);
      const updated = await tx.clinicClosure.update({ where: { id }, data: { isActive } });
      await this.audit.record(actorId, 'UPDATE', 'ClinicClosure', id, { metadata: { isActive } }, tx);
      return updated;
    }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable }).catch(scheduleConflict);
  }

  async deleteClosure(id: string, actorId: string) {
    return this.prisma.$transaction(async tx => {
      if (!await tx.clinicClosure.findUnique({ where: { id } })) throw new NotFoundException('Clinic closure not found.');
      await tx.clinicClosure.delete({ where: { id } });
      await this.audit.record(actorId, 'DELETE', 'ClinicClosure', id, {}, tx);
      return { id };
    }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable }).catch(scheduleConflict);
  }

  async closeSession(id: string, actorId: string) {
    return this.setSessionActive(id, false, actorId);
  }

  async availability(query: DoctorAvailabilityQueryDto) {
    await this.assertDoctor(query.doctorId);
    const from = new Date(query.from + 'T00:00:00+08:00');
    const to = new Date(new Date(query.to + 'T00:00:00+08:00').getTime() + DAY);
    if (!Number.isFinite(from.getTime()) || !Number.isFinite(to.getTime()) || from >= to || to.getTime() - from.getTime() > 93 * DAY) throw new BadRequestException('Choose an ordered availability range of at most 93 days.');
    const [windows, bookings, closures] = await Promise.all([
      this.prisma.doctorAvailability.findMany({
        where: {
          doctorId: query.doctorId,
          isActive: true,
          startsAt: { lt: to },
          OR: [
            { recursWeekly: false, endsAt: { gt: from } },
            { recursWeekly: true, OR: [{ recurrenceEndsAt: null }, { recurrenceEndsAt: { gte: from } }] },
          ],
        },
        orderBy: { startsAt: 'asc' },
      }),
      this.prisma.appointment.findMany({ where: { scheduledAt: { gte: new Date(from.getTime() - 240 * MINUTE), lt: to }, status: { in: [...ACTIVE_STATUSES] }, OR: [{ assignedToId: query.doctorId }, ...(query.patientId ? [{ patientId: query.patientId }] : [])] }, select: { scheduledAt: true, durationMins: true } }),
      this.prisma.clinicClosure.findMany({ where: { isActive: true, startsAt: { lt: to }, endsAt: { gt: from } }, select: { startsAt: true, endsAt: true } }),
    ]);
    const days = new Map<string, string[]>();
    for (const date of dateStrings(query.from, query.to)) {
      const starts = windows.flatMap(window => {
        const occurrence = occurrenceFor(window, date);
        return occurrence ? availableStarts(occurrence, query.durationMins || 30, bookings, Date.now(), closures) : [];
      });
      if (starts.length) days.set(date, starts);
    }
    return { doctorId: query.doctorId, timezone: 'Asia/Manila', days: [...days].map(([date, starts]) => ({ date, starts: [...new Set(starts)].sort() })) };
  }

  async validateBooking(doctorId: string | undefined, startsAt: Date, durationMins: number, tx: Prisma.TransactionClient) {
    if (!doctorId) throw new BadRequestException('Select a doctor before booking.');
    if (!Number.isFinite(startsAt.getTime()) || startsAt.getTime() <= Date.now()) throw new BadRequestException('Choose a future appointment time.');
    await this.assertDoctor(doctorId, tx);
    await tx.user.update({ where: { id: doctorId }, data: { updatedAt: new Date() } });
    const endsAt = new Date(startsAt.getTime() + durationMins * MINUTE);
    const closure = await tx.clinicClosure.findFirst({ where: { isActive: true, startsAt: { lt: endsAt }, endsAt: { gt: startsAt } }, select: { id: true } });
    if (closure) throw new ConflictException('The clinic is closed at this time. Choose another available time.');
    const day = localDate(startsAt);
    const sessions = await tx.doctorAvailability.findMany({
      where: {
        doctorId,
        isActive: true,
        startsAt: { lte: startsAt },
        OR: [
          { recursWeekly: false, endsAt: { gte: endsAt } },
          { recursWeekly: true, OR: [{ recurrenceEndsAt: null }, { recurrenceEndsAt: { gte: startsAt } }] },
        ],
      },
    });
    const session = sessions.find(schedule => {
      const occurrence = occurrenceFor(schedule, day);
      return occurrence && startsAt >= occurrence.startsAt && endsAt <= occurrence.endsAt && (startsAt.getTime() - occurrence.startsAt.getTime()) % (15 * MINUTE) === 0;
    });
    if (!session) throw new ConflictException('This time is outside the doctor’s available schedule. Refresh available dates and times.');
  }
}
