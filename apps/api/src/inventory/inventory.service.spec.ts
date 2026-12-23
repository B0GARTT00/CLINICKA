import { BadRequestException, ConflictException } from '@nestjs/common';
import { InventoryTransactionType } from '@prisma/client';
import { InventoryService } from './inventory.service';

function setup() {
  const prisma = {
    medicine: { findMany: jest.fn(), findUnique: jest.fn(), create: jest.fn() },
    inventoryTransaction: { findMany: jest.fn() },
    auditLog: { create: jest.fn() },
    $transaction: jest.fn(),
  };
  return { prisma, service: new InventoryService(prisma as never) };
}

describe('InventoryService', () => {
  afterEach(() => jest.useRealTimers());

  it('excludes expired batches from available stock and exposes batch states', async () => {
    jest.useFakeTimers().setSystemTime(new Date('2026-09-21T00:00:00.000Z'));
    const { prisma, service } = setup();
    prisma.medicine.findMany.mockResolvedValue([{
      id: 'medicine-1', name: 'Paracetamol', genericName: null, dosageForm: 'Tablet', unit: 'tablet', reorderLevel: 10,
      batches: [
        { id: 'expired', batchNumber: 'OLD', quantity: 50, expiresAt: new Date('2026-09-20T00:00:00.000Z') },
        { id: 'soon', batchNumber: 'SOON', quantity: 5, expiresAt: new Date('2026-10-01T00:00:00.000Z') },
        { id: 'empty', batchNumber: 'EMPTY', quantity: 0, expiresAt: new Date('2027-01-01T00:00:00.000Z') },
      ],
    }]);

    const [medicine] = await service.listMedicines();

    expect(medicine).toMatchObject({ stock: 5, totalStock: 55, expiredStock: 50, stockState: 'LOW_STOCK', lowStock: true });
    expect(medicine.batches.map((batch) => batch.state)).toEqual(['EXPIRED', 'EXPIRING_SOON', 'DEPLETED']);
    expect(medicine.batches.map((batch) => batch.dispensable)).toEqual([false, true, false]);
  });

  it('reports out of stock when only expired inventory remains', async () => {
    jest.useFakeTimers().setSystemTime(new Date('2026-09-21T00:00:00.000Z'));
    const { prisma, service } = setup();
    prisma.medicine.findMany.mockResolvedValue([{ id: 'medicine-1', name: 'Medicine', reorderLevel: 0, batches: [{ id: 'batch-1', quantity: 4, expiresAt: new Date('2026-01-01T00:00:00.000Z') }] }]);
    const [medicine] = await service.listMedicines();
    expect(medicine).toMatchObject({ stock: 0, expiredStock: 4, stockState: 'OUT_OF_STOCK' });
  });

  it('rejects stock-in for an already expired batch', async () => {
    jest.useFakeTimers().setSystemTime(new Date('2026-09-21T00:00:00.000Z'));
    const { prisma, service } = setup();
    prisma.medicine.findUnique.mockResolvedValue({ id: 'medicine-1', deletedAt: null });
    await expect(service.stockIn({ medicineId: 'medicine-1', batchNumber: 'OLD', expiresAt: '2026-09-20T00:00:00.000Z', quantity: 2 }, 'user-1')).rejects.toBeInstanceOf(BadRequestException);
    expect(prisma.$transaction).not.toHaveBeenCalled();
  });

  it('applies movement, medicine, search, and date filters to transaction history', async () => {
    const { prisma, service } = setup();
    prisma.inventoryTransaction.findMany.mockResolvedValue([]);
    await service.listTransactions({ type: InventoryTransactionType.DISPENSE, medicineId: 'medicine-1', search: 'LOT', from: '2026-09-01T00:00:00.000Z', to: '2026-09-30T23:59:59.999Z' });
    expect(prisma.inventoryTransaction.findMany).toHaveBeenCalledWith(expect.objectContaining({
      where: expect.objectContaining({ type: InventoryTransactionType.DISPENSE, createdAt: { gte: new Date('2026-09-01T00:00:00.000Z'), lte: new Date('2026-09-30T23:59:59.999Z') }, medicineBatch: { is: { AND: expect.any(Array) } } }),
      take: 250,
    }));
  });
});

describe('batch stock controls', () => {
  function batchSetup(expired = false) {
    const batch = { id: 'batch-1', medicineId: 'medicine-1', quantity: 10,
      expiresAt: new Date(expired ? '2020-01-01' : '2099-01-01'),
      medicine: { id: 'medicine-1', name: 'Test medicine', reorderLevel: 2 } };
    const tx = {
      medicineBatch: { findFirst: jest.fn().mockResolvedValue(batch), updateMany: jest.fn().mockResolvedValue({ count: 1 }),
        aggregate: jest.fn().mockResolvedValue({ _sum: { quantity: 7 } }) },
      inventoryTransaction: { create: jest.fn().mockResolvedValue({ id: 'movement-1' }), aggregate: jest.fn().mockResolvedValue({ _sum: { quantity: 8 } }) },
      auditLog: { create: jest.fn() },
    };
    const service = new InventoryService({ $transaction: (operation: (client: typeof tx) => unknown) => operation(tx) } as never);
    return { tx, service };
  }
  it('records damaged stock and the negative movement together', async () => {
    const { tx, service } = batchSetup();
    await service.adjustStock('batch-1', { type: 'DAMAGED', quantity: 3, expectedQuantity: 10, reason: 'Packaging damaged' }, 'nurse-1');
    expect(tx.medicineBatch.updateMany).toHaveBeenCalledWith({ where: { id: 'batch-1', quantity: 10 }, data: { quantity: 7 } });
    expect(tx.inventoryTransaction.create).toHaveBeenCalledWith({ data: { medicineBatchId: 'batch-1', type: 'DAMAGED', quantity: -3, reason: 'Packaging damaged', actorId: 'nurse-1' } });
    expect(tx.auditLog.create).toHaveBeenCalled();
  });
  it('rejects stale counts and stock removals exceeding the current batch', async () => {
    const { tx, service } = batchSetup();
    await expect(service.adjustStock('batch-1', { type: 'LOST', quantity: 2, expectedQuantity: 12, reason: 'Count' }, 'nurse')).rejects.toBeInstanceOf(ConflictException);
    await expect(service.adjustStock('batch-1', { type: 'LOST', quantity: 11, expectedQuantity: 10, reason: 'Count' }, 'nurse')).rejects.toBeInstanceOf(ConflictException);
    expect(tx.inventoryTransaction.create).not.toHaveBeenCalled();
  });
  it('allows expired disposal only on expired lots', async () => {
    const { service } = batchSetup();
    await expect(service.adjustStock('batch-1', { type: 'EXPIRED', quantity: 2, expectedQuantity: 10, reason: 'Disposal' }, 'nurse')).rejects.toBeInstanceOf(BadRequestException);
    const expired = batchSetup(true);
    await expired.service.adjustStock('batch-1', { type: 'EXPIRED', quantity: 10, expectedQuantity: 10, reason: 'Disposal' }, 'nurse');
    expect(expired.tx.medicineBatch.updateMany).toHaveBeenCalledWith(expect.objectContaining({ data: { quantity: 0 } }));
  });
  it('reconciles both physical stock and a mismatched ledger without erasing prior movements', async () => {
    const { tx, service } = batchSetup(true);
    await service.reconcileStock('batch-1', { countedQuantity: 6, expectedQuantity: 10, expectedLedgerQuantity: 8, reason: 'Physical count' }, 'nurse');
    expect(tx.medicineBatch.updateMany).toHaveBeenCalledWith({ where: { id: 'batch-1', quantity: 10 }, data: { quantity: 6 } });
    expect(tx.inventoryTransaction.create).toHaveBeenCalledWith({ data: expect.objectContaining({ type: 'ADJUSTMENT', quantity: -2, reason: 'Reconciliation: Physical count' }) });
    expect(tx.auditLog.create).toHaveBeenCalledWith({ data: expect.objectContaining({ metadata: expect.objectContaining({ before: 10, after: 6, ledgerBefore: 8, ledgerChange: -2 }) }) });
    await expect(service.reconcileStock('batch-1', { countedQuantity: 7, expectedQuantity: 10, expectedLedgerQuantity: 9, reason: 'Stale' }, 'nurse')).rejects.toBeInstanceOf(ConflictException);
    expect(tx.inventoryTransaction.create).toHaveBeenCalledTimes(1);
  });
});
