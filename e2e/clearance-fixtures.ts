import { test as base } from '@playwright/test';
import { prisma, student } from './support';

export const evidenceFile = {
  name: 'browser-clearance-evidence.png',
  mimeType: 'image/png',
  // A valid 1×1 PNG, with no external fixture or patient data.
  buffer: Buffer.from(
    'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=',
    'base64',
  ),
};

const requirementName = 'Browser clearance laboratory result';
const clearanceType = 'OJT';

type ClearanceFixture = {
  requirementId: string;
  requirementName: string;
  clearanceWhere: { academicYearId: string; patientId: string; type: string };
};

export const test = base.extend<{ clearanceFixture: ClearanceFixture }>({
  clearanceFixture: async ({}, use) => {
    const patient = await prisma.patient.findUniqueOrThrow({
      where: { patientNumber: 'E2E-STUDENT' },
      select: { id: true, email: true },
    });
    if (patient.email !== student.email) throw new Error('Expected the shared browser student fixture.');

    const academicYear = await prisma.academicYear.findFirst({ where: { isActive: true } })
      ?? await prisma.academicYear.create({
        data: {
          label: 'Browser test academic year',
          startsAt: new Date('2026-08-01T00:00:00Z'),
          endsAt: new Date('2027-07-31T23:59:59Z'),
          isActive: true,
          activeKey: 1,
        },
      });
    const clearanceWhere = {
      academicYearId: academicYear.id,
      patientId: patient.id,
      type: clearanceType,
    };
    const requirement = await prisma.healthRequirement.create({
      data: { name: requirementName, academicYearId: academicYear.id, applicableTo: 'STUDENT' },
    });

    try {
      await use({ requirementId: requirement.id, requirementName, clearanceWhere });
    } finally {
      // Remove only this workflow's records so retries can start a fresh draft.
      // The runner owns cleanup of the disposable DB and private upload directory.
      await prisma.$transaction([
        prisma.clearance.deleteMany({ where: clearanceWhere }),
        prisma.requirementSubmission.deleteMany({ where: { requirementId: requirement.id } }),
        prisma.healthRequirement.delete({ where: { id: requirement.id } }),
      ]);
    }
  },
});
