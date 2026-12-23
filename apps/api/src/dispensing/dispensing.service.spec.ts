import { DispensingService } from './dispensing.service';

describe('Dispensing low-stock notifications', () => {
  it.each([
    { remaining: 4, warns: true },
    { remaining: 2, warns: false },
    { remaining: 6, warns: false },
  ])('evaluates threshold crossings with $remaining units left', async ({ remaining, warns }) => {
    const medicine = { id: 'medicine', name: 'Test supply', reorderLevel: 5 };
    const items = [{ medicineBatchId: 'batch', quantity: 2 }];
    const tx = {
      medicineBatch: {
        updateMany: jest.fn().mockResolvedValue({ count: 1 }),
        aggregate: jest.fn().mockResolvedValue({ _sum: { quantity: remaining } }),
      },
      medicineDispensation: { create: jest.fn().mockResolvedValue({
        id: 'dispensation', items: [{ quantity: 2, medicineBatch: { medicine } }],
      }) },
      inventoryTransaction: { create: jest.fn() },
      user: { findMany: jest.fn().mockResolvedValue([{ id: 'nurse' }, { id: 'inventory-staff' }]) },
      notification: { createMany: jest.fn() },
    };
    const prisma = {
      patient: { findFirst: jest.fn().mockResolvedValue({ id: 'patient', patientNumber: 'P-1' }) },
      clinicVisit: { findUnique: jest.fn().mockResolvedValue({ patientId: 'patient' }) },
      $transaction: (callback: (client: typeof tx) => unknown) => callback(tx),
    };
    const validator = { validate: jest.fn().mockResolvedValue({ valid: true, warnings: [] }) };
    const service = new DispensingService(prisma as never, { record: jest.fn() } as never, validator as never, {} as never);
    await service.create({ patientId: 'patient', clinicVisitId: 'visit', items }, 'nurse');

    expect(tx.medicineBatch.aggregate).toHaveBeenCalledWith(expect.objectContaining({
      where: { medicineId: 'medicine', expiresAt: { gt: expect.any(Date) }, quantity: { gt: 0 } },
    }));
    if (!warns) {
      expect(tx.notification.createMany).not.toHaveBeenCalled();
      return;
    }
    expect(tx.user.findMany).toHaveBeenCalledWith(expect.objectContaining({
      where: { status: 'ACTIVE', deletedAt: null, roles: { some: { role: { name: { in: ['CLINIC_NURSE', 'CLINIC_STAFF'] } } } } },
    }));
    expect(tx.notification.createMany).toHaveBeenCalledWith({ data: ['nurse', 'inventory-staff'].map((userId) =>
      expect.objectContaining({
        userId, metadata: { event: 'MEDICINE_LOW_STOCK', href: '/inventory/medicines', entityId: 'medicine' },
      })) });
  });
});
