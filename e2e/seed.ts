import { PrismaClient } from '@prisma/client';
import argon2 from 'argon2';
import { Permission } from '../apps/api/src/auth/constants/permissions';
import { UserRole } from '../apps/api/src/auth/constants/roles';
import { ROLE_PERMISSIONS } from '../apps/api/src/auth/policies/role-permissions';
import { browserDatabaseUrl, nurse, student } from './settings';

export async function seedBrowserFixtures() {
  const prisma = new PrismaClient({ datasourceUrl: browserDatabaseUrl() });
  try {
    await prisma.permission.createMany({
      data: Object.values(Permission).map((key) => ({ key, description: key })),
    });
    const permissions = await prisma.permission.findMany();
    const roles = new Map<UserRole, string>();
    for (const name of Object.values(UserRole)) {
      const role = await prisma.role.create({ data: {
        name,
        description: `Browser fixture ${name}`,
        permissions: { create: permissions
          .filter(({ key }) => (ROLE_PERMISSIONS[name] as readonly string[]).includes(key))
          .map(({ id }) => ({ permissionId: id })) },
      } });
      roles.set(name, role.id);
    }

    const patient = await prisma.patient.create({ data: {
      patientNumber: 'E2E-STUDENT',
      type: 'STUDENT',
      firstName: 'Browser',
      lastName: 'Student',
      email: student.email,
      studentProfile: { create: { studentId: 'E2E-STUDENT', program: 'BSN', yearLevel: 2 } },
    } });
    const accounts = [
      { ...nurse, displayName: 'Browser Nurse', role: UserRole.CLINIC_NURSE, patientId: undefined },
      { ...student, displayName: 'Browser Student', role: UserRole.STUDENT, patientId: patient.id },
    ];
    for (const account of accounts) {
      await prisma.user.create({ data: {
        email: account.email,
        displayName: account.displayName,
        passwordHash: await argon2.hash(account.password),
        emailVerifiedAt: new Date(),
        patientId: account.patientId,
        roles: { create: { roleId: roles.get(account.role)! } },
      } });
    }
  } finally {
    await prisma.$disconnect();
  }
}
