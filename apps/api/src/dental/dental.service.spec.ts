import { DentalService } from './dental.service';

it('scopes appointments to the dentist and removes superseded exam follow-ups', async () => {
  const patient = { id: 'patient-1', firstName: 'Ana', lastName: 'Santos', patientNumber: 'P-1' };
  const prisma = {
    appointment: { findMany: jest.fn().mockResolvedValue([]) },
    dentalRecord: { findMany: jest.fn().mockResolvedValue([]) },
    medicalCertificate: { findMany: jest.fn().mockResolvedValueOnce([]).mockResolvedValueOnce([
      { id: 'certificate-1', patient, followUpAt: new Date('2027-05-13T00:00:00Z') },
    ]) },
    patient: { findMany: jest.fn().mockResolvedValue([
      { ...patient, dentalRecords: [{ id: 'exam-1', recommendation: 'CLEARED_FOR_ENROLLMENT', waiverDueAt: null }] },
      { ...patient, id: 'patient-2', dentalRecords: [{ id: 'exam-2', recommendation: 'DEFERRED_PENDING_TREATMENT', waiverDueAt: null }] },
    ]) },
  };
  const dashboard = await new DentalService(prisma as never).dashboard('dentist-1', new Date('2027-05-10T20:00:00Z'));
  expect(dashboard.today).toBe('2027-05-11');
  expect(prisma.appointment.findMany).toHaveBeenCalledWith(expect.objectContaining({
    where: expect.objectContaining({ assignedToId: 'dentist-1', scheduledAt: { gte: new Date('2027-05-10T16:00:00Z') } }),
  }));
  expect(prisma.medicalCertificate.findMany).toHaveBeenCalledWith(expect.objectContaining({
    where: expect.objectContaining({
      formMetadata: { path: '$.specialty', equals: 'DENTAL' },
      OR: expect.arrayContaining([{ issuedById: 'dentist-1' }]),
    }),
  }));
  expect(dashboard.followUps).toMatchObject([
    { id: 'certificate-1', kind: 'CERTIFICATE' },
    { id: 'exam-2', kind: 'TREATMENT' },
  ]);
});
