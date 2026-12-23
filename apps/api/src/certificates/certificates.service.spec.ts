import { CertificatesService } from './certificates.service';

it('notifies the linked patient on issuance without disclosing certificate details', async () => {
  const tx = {
    medicalCertificate: { create: jest.fn().mockResolvedValue({ id: 'certificate', issuedAt: new Date() }) },
    user: { findFirst: jest.fn().mockResolvedValue({ id: 'patient-user' }) },
    notification: { create: jest.fn() },
  };
  const prisma = {
    patient: { findFirst: jest.fn().mockResolvedValue({ id: 'patient' }) },
    auditLog: { create: jest.fn() },
    $transaction: (operation: (client: typeof tx) => unknown) => operation(tx),
  };
  await new CertificatesService(prisma as never).create({
    patientId: 'patient', type: 'OTHER', purpose: 'Private purpose', findings: 'Private findings',
  }, 'issuer');

  expect(tx.user.findFirst).toHaveBeenCalledWith({
    where: { patientId: 'patient', status: 'ACTIVE', deletedAt: null }, select: { id: true },
  });
  expect(tx.notification.create).toHaveBeenCalledWith({ data: expect.objectContaining({
    userId: 'patient-user',
    body: expect.not.stringContaining('Private'),
    metadata: { event: 'MEDICAL_CERTIFICATE_ISSUED', entityId: 'certificate' },
  }) });
});
