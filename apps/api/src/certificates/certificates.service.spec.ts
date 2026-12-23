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

it('marks the original certificate corrected when a replacement is issued', async () => {
  const tx = {
    medicalCertificate: {
      findUnique: jest.fn().mockResolvedValue({ id: 'original', patientId: 'patient', status: 'ACTIVE' }),
      updateMany: jest.fn().mockResolvedValue({ count: 1 }),
      create: jest.fn().mockResolvedValue({ id: 'replacement', issuedAt: new Date() }),
    },
    user: { findFirst: jest.fn().mockResolvedValue({ id: 'patient-user' }) },
    notification: { create: jest.fn() },
    auditLog: { create: jest.fn() },
  };
  const prisma = {
    patient: { findFirst: jest.fn().mockResolvedValue({ id: 'patient' }) },
    auditLog: { create: jest.fn() },
    $transaction: (operation: (client: typeof tx) => unknown) => operation(tx),
  };

  await new CertificatesService(prisma as never).create({
    patientId: 'patient', type: 'OTHER', purpose: 'Corrected purpose', correctsId: 'original',
  }, 'issuer');

  expect(tx.medicalCertificate.updateMany).toHaveBeenCalledWith({
    where: { id: 'original', status: 'ACTIVE' },
    data: { status: 'CORRECTED' },
  });
  expect(tx.medicalCertificate.create).toHaveBeenCalledWith(expect.objectContaining({
    data: expect.objectContaining({ correctsId: 'original', patientId: 'patient' }),
  }));
});

it('revokes an active certificate and notifies the patient when it was already sent', async () => {
  const revoked = { id: 'certificate', patientId: 'patient', sentAt: new Date(), issuedAt: new Date() };
  const tx = {
    medicalCertificate: {
      updateMany: jest.fn().mockResolvedValue({ count: 1 }),
      findUniqueOrThrow: jest.fn().mockResolvedValue(revoked),
    },
    user: { findFirst: jest.fn().mockResolvedValue({ id: 'patient-user' }) },
    notification: { create: jest.fn() },
  };
  const prisma = {
    auditLog: { create: jest.fn() },
    $transaction: (operation: (client: typeof tx) => unknown) => operation(tx),
  };

  await new CertificatesService(prisma as never).revoke('certificate', 'Issued in error', 'staff');

  expect(tx.medicalCertificate.updateMany).toHaveBeenCalledWith({
    where: { id: 'certificate', status: 'ACTIVE' },
    data: expect.objectContaining({ status: 'REVOKED', revokedById: 'staff', revokedReason: 'Issued in error' }),
  });
  expect(tx.notification.create).toHaveBeenCalledWith({ data: expect.objectContaining({
    userId: 'patient-user',
    metadata: expect.objectContaining({ event: 'MEDICAL_CERTIFICATE_REVOKED', href: '/my-certificates' }),
  }) });
});
