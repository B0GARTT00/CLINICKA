import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { AuditAction, InventoryTransactionType, NotificationType, Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { AdjustStockDto, CreateMedicineDto, InventoryTransactionQueryDto, ReconcileStockDto, StockInDto, UpdateMedicineInventoryDto } from './dto';
import { DuplicateRecordException } from '../common/filters/duplicate-record.exception';

const EXPIRING_SOON_DAYS = 30;

@Injectable()
export class InventoryService {
  constructor(private readonly prisma: PrismaService) {}

  async listMedicines() {
    const medicines = await this.prisma.medicine.findMany({ where: { deletedAt: null }, include: { batches: { orderBy: { expiresAt: 'asc' } } }, orderBy: { name: 'asc' } });
    const now = new Date();
    const expiringSoonAt = new Date(now.getTime() + EXPIRING_SOON_DAYS * 24 * 60 * 60 * 1000);
    return medicines.map((medicine) => {
      const batches = medicine.batches.map((batch) => {
        const expired = batch.expiresAt <= now;
        const depleted = batch.quantity <= 0;
        const state = expired ? 'EXPIRED' : depleted ? 'DEPLETED' : batch.expiresAt <= expiringSoonAt ? 'EXPIRING_SOON' : 'AVAILABLE';
        return { ...batch, state, dispensable: !expired && !depleted };
      });
      const stock = batches.reduce((total, batch) => total + (batch.dispensable ? batch.quantity : 0), 0);
      const totalStock = batches.reduce((total, batch) => total + batch.quantity, 0);
      const expiredStock = batches.reduce((total, batch) => total + (batch.state === 'EXPIRED' ? batch.quantity : 0), 0);
      const stockState = stock === 0 ? 'OUT_OF_STOCK' : stock <= medicine.reorderLevel ? 'LOW_STOCK' : 'IN_STOCK';
      return { ...medicine, batches, stock, totalStock, expiredStock, stockState, lowStock: stockState !== 'IN_STOCK' };
    });
  }

  async createMedicine(dto: CreateMedicineDto, actorId: string) {
    const identity = { name: dto.name.trim(), dosageForm: dto.dosageForm.trim(), unit: dto.unit.trim() };
    if (!identity.name || !identity.dosageForm || !identity.unit) throw new BadRequestException('Medicine name, dosage form and unit are required.');
    return this.prisma.$transaction(async (tx) => {
      const brand = dto.brand?.trim() || null;
      const genericName = dto.genericName?.trim() || null;
      const existing = await tx.medicine.findFirst({ where: { ...identity, deletedAt: null, AND: [brand ? { brand } : { OR: [{ brand: null }, { brand: '' }] }, genericName ? { genericName } : { OR: [{ genericName: null }, { genericName: '' }] }] } });
      if (existing) throw new DuplicateRecordException('A medicine with the same name, dosage form, unit, brand and generic name already exists. Use its existing inventory record.');
      const medicine = await tx.medicine.create({ data: { ...dto, ...identity, brand, genericName, category: dto.category?.trim() || null } });
      await tx.auditLog.create({ data: { actorId, action: AuditAction.MEDICINE_CREATED, entity: 'Medicine', entityId: medicine.id } });
      return medicine;
    }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
  }

  async updateMedicine(id: string, dto: UpdateMedicineInventoryDto, actorId: string) {
    return this.prisma.$transaction(async (tx) => {
      const before = await tx.medicine.findFirst({ where: { id, deletedAt: null } });
      if (!before) throw new NotFoundException('Medicine not found.');
      const updated = await tx.medicine.update({ where: { id, deletedAt: null }, data: {
        category: dto.category === undefined ? undefined : dto.category?.trim() || null,
        reorderLevel: dto.reorderLevel,
      } });
      await tx.auditLog.create({ data: { actorId, action: AuditAction.UPDATE, entity: 'Medicine', entityId: id,
        metadata: { before: { category: before.category, reorderLevel: before.reorderLevel },
          after: { category: updated.category, reorderLevel: updated.reorderLevel } } } });
      return updated;
    });
  }

  async stockIn(dto: StockInDto, actorId: string) {
    const medicine = await this.prisma.medicine.findUnique({ where: { id: dto.medicineId } });
    if (!medicine || medicine.deletedAt) throw new NotFoundException('Medicine not found.');
    const expiresAt = new Date(dto.expiresAt);
    if (expiresAt <= new Date()) throw new BadRequestException('Expiration date must be in the future.');
    const batch = await this.prisma.$transaction(async (transaction) => {
      const existing = await transaction.medicineBatch.findUnique({ where: { medicineId_batchNumber: { medicineId: dto.medicineId, batchNumber: dto.batchNumber } } });
      if (existing && (existing.expiresAt <= new Date() || existing.expiresAt.getTime() !== expiresAt.getTime())) {
        throw new ConflictException('This batch has a different or expired expiration date. Verify the lot number and use a new batch for different stock.');
      }
      const updated = existing
        ? await transaction.medicineBatch.update({ where: { id: existing.id }, data: { quantity: { increment: dto.quantity }, supplier: dto.supplier?.trim() || undefined } })
        : await transaction.medicineBatch.create({ data: { medicineId: dto.medicineId, batchNumber: dto.batchNumber, expiresAt, quantity: dto.quantity, supplier: dto.supplier } });
      await transaction.inventoryTransaction.create({ data: { medicineBatchId: updated.id, type: InventoryTransactionType.STOCK_IN, quantity: dto.quantity, actorId,
        reason: dto.supplier?.trim() ? `Supplier: ${dto.supplier.trim()}` : undefined } });
      return updated;
    }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
    await this.audit(actorId, AuditAction.MEDICINE_STOCKED_IN, batch.id);
    return batch;
  }

  async adjustStock(id: string, dto: AdjustStockDto, actorId: string) {
    return this.prisma.$transaction(async (tx) => {
      const batch = await this.loadBatch(tx, id, dto.expectedQuantity);
      const now = new Date();
      const expired = batch.expiresAt <= now;
      if (dto.quantity === 0 || (dto.type !== 'ADJUSTMENT' && dto.quantity <= 0)) {
        throw new BadRequestException('Enter a non-zero adjustment or a positive quantity for stock removal.');
      }
      if (dto.type === 'EXPIRED' && !expired) throw new BadRequestException('Only expired batches can be recorded as expired stock.');
      const change = dto.type === 'ADJUSTMENT' ? dto.quantity : -dto.quantity;
      if (expired && change > 0) throw new BadRequestException('Expired stock cannot be increased through an adjustment.');
      const quantity = batch.quantity + change;
      if (quantity < 0) throw new ConflictException('The removal exceeds the batch stock.');
      return this.recordStockChange(tx, batch, quantity, change, dto.type, dto.reason, actorId, now);
    }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
  }

  async reconciliation() {
    return this.prisma.$transaction(async (tx) => {
      const [batches, totals] = await Promise.all([
        tx.medicineBatch.findMany({ where: { medicine: { deletedAt: null } }, include: { medicine: true }, orderBy: [{ medicine: { name: 'asc' } }, { batchNumber: 'asc' }] }),
        tx.inventoryTransaction.groupBy({ by: ['medicineBatchId'], _sum: { quantity: true } }),
      ]);
      const ledger = new Map(totals.map(row => [row.medicineBatchId, row._sum.quantity ?? 0]));
      return batches.map(batch => {
        const ledgerQuantity = ledger.get(batch.id) ?? 0;
        return { batchId: batch.id, medicineId: batch.medicineId, medicine: batch.medicine.name, batchNumber: batch.batchNumber,
          quantity: batch.quantity, ledgerQuantity, difference: batch.quantity - ledgerQuantity };
      });
    }, { isolationLevel: Prisma.TransactionIsolationLevel.RepeatableRead });
  }

  async reconcileStock(id: string, dto: ReconcileStockDto, actorId: string) {
    return this.prisma.$transaction(async (tx) => {
      const batch = await this.loadBatch(tx, id, dto.expectedQuantity);
      const ledgerQuantity = (await tx.inventoryTransaction.aggregate({ where: { medicineBatchId: id }, _sum: { quantity: true } }))._sum.quantity ?? 0;
      if (ledgerQuantity !== dto.expectedLedgerQuantity) throw new ConflictException('The stock ledger has changed. Refresh reconciliation and count again.');
      // A reconciliation corrects the ledger from its actual balance to the physical count,
      // including previously unrecorded opening stock. Existing movement records are retained.
      return this.recordStockChange(tx, batch, dto.countedQuantity, dto.countedQuantity - ledgerQuantity,
        InventoryTransactionType.ADJUSTMENT, dto.reason, actorId, new Date(), ledgerQuantity);
    }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
  }

  private async loadBatch(tx: Prisma.TransactionClient, id: string, expectedQuantity: number) {
    const batch = await tx.medicineBatch.findFirst({ where: { id, medicine: { deletedAt: null } }, include: { medicine: true } });
    if (!batch) throw new NotFoundException('Medicine batch not found.');
    if (batch.quantity !== expectedQuantity) throw new ConflictException('Batch quantity has changed. Refresh the stock and review your count.');
    return batch;
  }

  private async recordStockChange(
    tx: Prisma.TransactionClient,
    batch: Awaited<ReturnType<InventoryService['loadBatch']>>,
    quantity: number,
    ledgerChange: number,
    type: InventoryTransactionType,
    reason: string,
    actorId: string,
    now: Date,
    ledgerBefore?: number,
  ) {
    const note = reason.trim();
    if (!note) throw new BadRequestException('An adjustment reason is required.');
    if (quantity > 2_147_483_647 || ledgerChange < -2_147_483_648 || ledgerChange > 2_147_483_647) {
      throw new BadRequestException('The resulting stock or ledger change exceeds the supported quantity.');
    }
    const changed = await tx.medicineBatch.updateMany({ where: { id: batch.id, quantity: batch.quantity }, data: { quantity } });
    if (!changed.count) throw new ConflictException('Batch quantity has changed. Refresh the stock.');
    const reconciliation = ledgerBefore !== undefined;
    const movement = await tx.inventoryTransaction.create({ data: {
      medicineBatchId: batch.id, type, quantity: ledgerChange, actorId, reason: reconciliation ? `Reconciliation: ${note}` : note,
    } });
    await tx.auditLog.create({ data: { actorId, action: AuditAction.UPDATE, entity: 'MedicineBatch', entityId: batch.id,
      metadata: { event: reconciliation ? 'STOCK_RECONCILED' : 'STOCK_ADJUSTED', movementId: movement.id,
        before: batch.quantity, after: quantity, ledgerChange, ...(reconciliation ? { ledgerBefore } : {}), reason: note } } });
    if (batch.expiresAt > now && quantity < batch.quantity) {
      const available = (await tx.medicineBatch.aggregate({ where: { medicineId: batch.medicineId, expiresAt: { gt: now }, quantity: { gt: 0 } }, _sum: { quantity: true } }))._sum.quantity ?? 0;
      if (available <= batch.medicine.reorderLevel && available + batch.quantity - quantity > batch.medicine.reorderLevel) {
        const recipients = await tx.user.findMany({ where: { status: 'ACTIVE', deletedAt: null, roles: { some: { role: { name: { in: ['CLINIC_NURSE', 'CLINIC_STAFF'] } } } } }, select: { id: true } });
        if (recipients.length) await tx.notification.createMany({ data: recipients.map(({ id: userId }) => ({
          userId, type: NotificationType.SYSTEM, title: 'Low medicine stock',
          body: `${batch.medicine.name} reached its reorder level. Available stock: ${available}.`,
          metadata: { event: 'MEDICINE_LOW_STOCK', href: '/inventory/medicines', entityId: batch.medicineId },
        })) });
      }
    }
    return { batchId: batch.id, quantity, movement };
  }

  listTransactions(query: InventoryTransactionQueryDto = {}) {
    const where: Prisma.InventoryTransactionWhereInput = {};
    if (query.type) where.type = query.type;
    if (query.batchId) where.medicineBatchId = query.batchId;
    const batchConditions: Prisma.MedicineBatchWhereInput[] = [];
    if (query.medicineId) batchConditions.push({ medicineId: query.medicineId });
    if (query.search) {
      batchConditions.push({
        OR: [
          { batchNumber: { contains: query.search } },
          { medicine: { OR: [{ name: { contains: query.search } }, { genericName: { contains: query.search } }] } },
        ],
      });
    }
    if (batchConditions.length) where.medicineBatch = { is: { AND: batchConditions } };
    if (query.from || query.to) {
      where.createdAt = {
        ...(query.from ? { gte: new Date(query.from) } : {}),
        ...(query.to ? { lte: new Date(query.to) } : {}),
      };
    }
    return this.prisma.inventoryTransaction.findMany({ where, include: { medicineBatch: { include: { medicine: true } }, actor: { select: { displayName: true } } }, orderBy: [{ createdAt: 'desc' }, { id: 'desc' }], take: 250, skip: ((query.page ?? 1) - 1) * 250 });
  }

  private audit(actorId: string, action: AuditAction, entityId: string) {
    return this.prisma.auditLog.create({ data: { actorId, action, entity: 'Medicine', entityId } });
  }
}
