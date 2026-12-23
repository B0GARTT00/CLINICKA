import { DoctorAvailabilityService } from './doctor-availability.service';
import { AppointmentStatus, AppointmentType } from '@prisma/client';
import { AuditService } from '../audit/audit.service';
import { CapacityChecker } from './capacity/capacity-checker';
import { AppointmentsService } from './appointments.service';
import { AppointmentStateMachine } from './state-machine/appointment-state-machine';

describe('AppointmentsService scheduling integration', () => {
  const prisma = {
    user: { findFirst: jest.fn().mockResolvedValue({ id: 'portal-user' }) },
    notification: { create: jest.fn() },
    patient: { findFirst: jest.fn() },
    appointment: {
      findMany: jest.fn(),
      findFirst: jest.fn(),
      findUnique: jest.fn(),
      create: jest.fn(),
      update: jest.fn(),
    },
    clinicVisit: { findFirst: jest.fn() },
    $transaction: jest.fn(),
  };
  const audit = { record: jest.fn() };
  const stateMachine = { transition: jest.fn(), checkIn: jest.fn() };
  const availability = { validateBooking: jest.fn().mockResolvedValue(undefined) };
  const capacity = new CapacityChecker(prisma as never);
  const service = new AppointmentsService(
    prisma as never,
    audit as unknown as AuditService,
    capacity,
    stateMachine as unknown as AppointmentStateMachine,
    availability as unknown as DoctorAvailabilityService,
  );
  const patient = { id: 'patient-1' };
  const requested = {
    patientId: patient.id,
    scheduledAt: '2026-09-20T10:15:00.000Z',
    durationMins: 30,
    purpose: 'Consultation',
    type: AppointmentType.CONSULTATION,
    assignedToId: 'doctor-1',
  };

  beforeEach(() => {
    jest.clearAllMocks();
    prisma.patient.findFirst.mockResolvedValue(patient);
    prisma.clinicVisit.findFirst.mockResolvedValue(null);
    prisma.$transaction.mockImplementation(
      (operation: (client: typeof prisma) => unknown) => operation(prisma),
    );
    prisma.appointment.create.mockResolvedValue({ id: 'appointment-1', patient });
    audit.record.mockResolvedValue({});
  });

  it('limits doctors to their own upcoming appointments', async () => {
    prisma.appointment.findMany.mockResolvedValue([]);

    await service.upcoming('doctor-1');

    expect(prisma.appointment.findMany).toHaveBeenCalledWith(expect.objectContaining({
      where: expect.objectContaining({ assignedToId: 'doctor-1' }),
    }));
  });

  it('prevents a doctor from checking in another doctor’s appointment', async () => {
    prisma.appointment.findFirst.mockResolvedValue(null);

    await expect(service.checkIn('appointment-2', 'doctor-1', 'doctor-1')).rejects.toThrow('Appointment not found');
    expect(stateMachine.checkIn).not.toHaveBeenCalled();
  });

  it('reopens the existing visit when the appointment was already checked in', async () => {
    prisma.appointment.findUnique.mockResolvedValue({ id: 'appointment-1', status: AppointmentStatus.CHECKED_IN });
    prisma.clinicVisit.findFirst.mockResolvedValue({ id: 'visit-1' });

    await expect(service.checkIn('appointment-1', 'nurse-1')).resolves.toMatchObject({
      appointment: { id: 'appointment-1', status: AppointmentStatus.CHECKED_IN },
      visit: { id: 'visit-1' },
    });
    expect(stateMachine.checkIn).not.toHaveBeenCalled();
  });

  it('returns appointments for a requested week and requires both range dates', async () => {
    prisma.appointment.findMany.mockResolvedValue([]);

    await service.upcoming('doctor-1', { from: '2027-01-04', to: '2027-01-10' });

    expect(prisma.appointment.findMany).toHaveBeenCalledWith(expect.objectContaining({
      where: expect.objectContaining({
        assignedToId: 'doctor-1',
        scheduledAt: { gte: new Date('2027-01-03T16:00:00.000Z'), lt: new Date('2027-01-10T16:00:00.000Z') },
      }),
    }));
    expect(() => service.upcoming('doctor-1', { from: '2027-01-04' })).toThrow('both the start and end dates');
  });

  it('rejects a competing partially overlapping slot', async () => {
    prisma.appointment.findMany.mockResolvedValue([
      {
        id: 'existing',
        patientId: 'patient-2',
        assignedToId: 'doctor-1',
        scheduledAt: new Date('2026-09-20T10:00:00.000Z'),
        durationMins: 30,
        status: AppointmentStatus.CONFIRMED,
      },
    ]);

    await expect(service.create(requested, 'staff-1')).rejects.toThrow(
      'Appointment overlaps with existing booking',
    );
    expect(prisma.appointment.create).not.toHaveBeenCalled();
  });

  it('accepts the immediately adjacent slot in the same serializable transaction', async () => {
    prisma.appointment.findMany.mockResolvedValue([
      {
        id: 'existing',
        patientId: 'patient-2',
        assignedToId: 'doctor-1',
        scheduledAt: new Date('2026-09-20T10:00:00.000Z'),
        durationMins: 30,
        status: AppointmentStatus.CONFIRMED,
      },
    ]);

    await expect(
      service.create({ ...requested, scheduledAt: '2026-09-20T10:30:00.000Z' }, 'staff-1'),
    ).resolves.toMatchObject({ id: 'appointment-1' });
    expect(prisma.$transaction).toHaveBeenCalledTimes(1);
    expect(prisma.appointment.create).toHaveBeenCalledTimes(1);
  });

  it('rechecks doctor availability before capacity and does not create an unavailable appointment', async () => {
    availability.validateBooking.mockRejectedValueOnce(new Error('Doctor unavailable'));
    await expect(service.create(requested, 'nurse')).rejects.toThrow('Doctor unavailable');
    expect(prisma.appointment.findMany).not.toHaveBeenCalled();
    expect(prisma.appointment.create).not.toHaveBeenCalled();
  });

  it('validates the new schedule during rescheduling and preserves the selected doctor', async () => {
    prisma.appointment.findUnique.mockResolvedValue({ id: 'old', patientId: 'patient-1', assignedToId: 'doctor-1', type: AppointmentType.CONSULTATION, durationMins: 30, purpose: 'Consultation', status: AppointmentStatus.PENDING });
    prisma.appointment.findMany.mockResolvedValue([]);
    await service.reschedule('old', { scheduledAt: requested.scheduledAt, assignedToId: 'doctor-2' }, 'nurse');
    expect(availability.validateBooking).toHaveBeenCalledWith('doctor-2', new Date(requested.scheduledAt), 30, prisma);
    expect(prisma.appointment.create).toHaveBeenCalledWith(expect.objectContaining({ data: expect.objectContaining({ assignedToId: 'doctor-2', rescheduledFromId: 'old' }) }));
    expect(prisma.appointment.update).toHaveBeenCalledWith({ where: { id: 'old', status: 'PENDING' }, data: { status: 'RESCHEDULED' } });
    expect(prisma.notification.create).toHaveBeenCalledWith({ data: expect.objectContaining({
      userId: 'portal-user', metadata: { event: 'APPOINTMENT_RESCHEDULED', entityId: 'appointment-1', scheduledAt: requested.scheduledAt },
    }) });
  });

  it('routes CHECKED_IN through the linked-visit operation', async () => {
    stateMachine.checkIn.mockResolvedValue({ visit: { id: 'visit-1' } });

    await service.updateStatus('appointment-1', AppointmentStatus.CHECKED_IN, 'staff-1');

    expect(stateMachine.checkIn).toHaveBeenCalledWith('appointment-1', 'staff-1');
    expect(stateMachine.transition).not.toHaveBeenCalled();
  });
});
