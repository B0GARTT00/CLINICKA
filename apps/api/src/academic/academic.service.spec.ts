import { BadRequestException, ConflictException } from '@nestjs/common';
import { AcademicService } from './academic.service';

describe('AcademicService period invariants', () => {
  const prisma = {
    academicYear: { findFirst: jest.fn(), findMany: jest.fn(), findUnique: jest.fn(), create: jest.fn(), updateMany: jest.fn(), update: jest.fn() },
    semester: { findFirst: jest.fn(), findMany: jest.fn(), findUnique: jest.fn(), create: jest.fn(), updateMany: jest.fn(), update: jest.fn() },
    auditLog: { create: jest.fn() },
    $transaction: jest.fn(),
  };
  const service = new AcademicService(prisma as never);

  beforeEach(() => {
    jest.clearAllMocks();
    prisma.academicYear.findFirst.mockResolvedValue(null);
    prisma.semester.findFirst.mockResolvedValue(null);
    prisma.auditLog.create.mockResolvedValue({});
    prisma.$transaction.mockImplementation((callback) => callback(prisma));
  });

  it('rejects an academic year whose start is not before its end', async () => {
    await expect(service.createYear({ label: '2027-2028', startsAt: '2028-01-01', endsAt: '2027-01-01' }, 'actor'))
      .rejects.toBeInstanceOf(BadRequestException);
    expect(prisma.academicYear.create).not.toHaveBeenCalled();
  });

  it('rejects overlapping academic years', async () => {
    prisma.academicYear.findFirst.mockResolvedValue({ id: 'existing' });
    await expect(service.createYear({ label: '2027-2028', startsAt: '2027-08-01', endsAt: '2028-07-31' }, 'actor'))
      .rejects.toBeInstanceOf(ConflictException);
  });

  it('requires semester dates to be contained by their academic year', async () => {
    prisma.academicYear.findUnique.mockResolvedValue({ id: 'ay', startsAt: new Date('2027-08-01'), endsAt: new Date('2028-07-31') });
    await expect(service.createSemester({ academicYearId: 'ay', term: 'FIRST' as never, label: 'First', startsAt: '2027-07-01', endsAt: '2027-12-01' }, 'actor'))
      .rejects.toBeInstanceOf(BadRequestException);
  });

  it('does not allow adding a semester to an archived academic year', async () => {
    prisma.academicYear.findUnique.mockResolvedValue({
      id: 'ay',
      startsAt: new Date('2027-08-01'),
      endsAt: new Date('2028-07-31'),
      archiveStatus: 'ARCHIVED',
    });

    await expect(service.createSemester({ academicYearId: 'ay', term: 'FIRST' as never, label: 'First', startsAt: '2027-08-15', endsAt: '2027-12-01' }, 'actor'))
      .rejects.toBeInstanceOf(ConflictException);
    expect(prisma.semester.create).not.toHaveBeenCalled();
  });

  it('rejects overlapping semesters in one academic year', async () => {
    prisma.academicYear.findUnique.mockResolvedValue({ id: 'ay', startsAt: new Date('2027-08-01'), endsAt: new Date('2028-07-31') });
    prisma.semester.findFirst.mockResolvedValue({ id: 'semester-existing' });
    await expect(service.createSemester({ academicYearId: 'ay', term: 'SECOND' as never, label: 'Second', startsAt: '2027-11-01', endsAt: '2028-03-01' }, 'actor'))
      .rejects.toBeInstanceOf(ConflictException);
  });

  it('activates a semester and its year while deactivating every previous selection', async () => {
    prisma.semester.findUnique.mockResolvedValue({ id: 'semester-2', academicYearId: 'ay-2', archiveStatus: 'ACTIVE' });
    prisma.academicYear.findUnique.mockResolvedValue({ archiveStatus: 'ACTIVE' });
    prisma.semester.update.mockResolvedValue({ id: 'semester-2', isActive: true });

    await service.activateSemester('semester-2');

    expect(prisma.semester.updateMany).toHaveBeenCalledWith({ data: { isActive: false, activeKey: null } });
    expect(prisma.academicYear.updateMany).toHaveBeenCalledWith({ data: { isActive: false, activeKey: null } });
    expect(prisma.academicYear.update).toHaveBeenCalledWith({ where: { id: 'ay-2' }, data: { isActive: true, activeKey: 1 } });
    expect(prisma.semester.update).toHaveBeenCalledWith({ where: { id: 'semester-2' }, data: { isActive: true, activeKey: 1 } });
  });

  it('refuses to activate an archived year', async () => {
    prisma.academicYear.findUnique.mockResolvedValue({ id: 'old-year', archiveStatus: 'ARCHIVED' });

    await expect(service.activateYear('old-year')).rejects.toBeInstanceOf(ConflictException);
    expect(prisma.$transaction).not.toHaveBeenCalled();
  });

  it('returns the active year and semester for the global period indicator', async () => {
    prisma.academicYear.findMany.mockResolvedValue([{
      id: 'year-1',
      label: '2027-2028',
    }]);
    prisma.semester.findMany.mockResolvedValue([{ id: 'semester-1', label: 'First Semester', academicYearId: 'year-1' }]);

    await expect(service.activePeriod()).resolves.toEqual({
      academicYear: { id: 'year-1', label: '2027-2028' },
      semester: { id: 'semester-1', label: 'First Semester' },
    });
  });

  it('fails closed when legacy data contains multiple active years', async () => {
    prisma.academicYear.findMany.mockResolvedValue([{ id: 'year-1', semesters: [] }, { id: 'year-2', semesters: [] }]);

    await expect(service.activePeriod()).rejects.toBeInstanceOf(ConflictException);
  });

  it('fails closed when an active semester has no active year', async () => {
    prisma.academicYear.findMany.mockResolvedValue([]);
    prisma.semester.findMany.mockResolvedValue([{ id: 'orphan-semester', academicYearId: 'year-1' }]);

    await expect(service.activePeriod()).rejects.toBeInstanceOf(ConflictException);
  });

  it('archives an inactive year and its semesters while preserving linked records', async () => {
    prisma.academicYear.findUnique.mockResolvedValue({ id: 'old-year', isActive: false });
    prisma.academicYear.update.mockResolvedValue({ id: 'old-year', archiveStatus: 'ARCHIVED' });

    await service.archiveYear('old-year', 'actor');

    expect(prisma.semester.updateMany).toHaveBeenCalledWith({
      where: { academicYearId: 'old-year' },
      data: { isActive: false, activeKey: null, archiveStatus: 'ARCHIVED' },
    });
    expect(prisma.academicYear.update).toHaveBeenCalledWith({
      where: { id: 'old-year' },
      data: { isActive: false, activeKey: null, archiveStatus: 'ARCHIVED' },
    });
    expect(prisma.auditLog.create).toHaveBeenCalledWith({
      data: { actorId: 'actor', action: 'ARCHIVE', entity: 'AcademicYear', entityId: 'old-year' },
    });
  });

  it('does not archive an active semester', async () => {
    prisma.semester.findUnique.mockResolvedValue({ id: 'active-semester', isActive: true });

    await expect(service.archiveSemester('active-semester', 'actor')).rejects.toBeInstanceOf(ConflictException);
    expect(prisma.semester.update).not.toHaveBeenCalled();
  });
});
