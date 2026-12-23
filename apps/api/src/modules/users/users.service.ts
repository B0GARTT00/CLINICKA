import { DuplicateRecordException } from '../../common/filters/duplicate-record.exception';
import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { randomBytes } from 'node:crypto';
import { PrismaService } from '../../prisma/prisma.service';
import { CreateUserDto } from './dto/create-users.dto';
import { UpdateUserDto } from './dto/update-users.dto';
import { QueryUsersDto } from './dto/query-users.dto';
import { AuditAction, Prisma, UserStatus } from '@prisma/client';
import { notifyAccount } from '../../communications/clinic-notifications';
import { ROLE_PERMISSIONS } from '../../auth/policies/role-permissions';
import { UserRole } from '../../auth/constants/roles';
import argon2 from 'argon2';
import { CreateClinicianTicketDto } from './dto/clinician-ticket.dto';

type SafeUser = {
  id: string;
  email: string;
  displayName: string;
  status: UserStatus;
  patientId: string | null;
  patient?: { patientNumber: string; firstName: string; lastName: string; type: string } | null;
  isTemporary: boolean;
  roles: { id: string; name: string }[];
  createdAt: Date;
  updatedAt: Date;
};

type PaginatedUsers = {
  data: SafeUser[];
  meta: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
  };
};

@Injectable()
export class UsersService {
  constructor(private readonly prisma: PrismaService) {}

  async createClinicianTicket(
    dto: CreateClinicianTicketDto,
    actorId: string,
    ipAddress?: string,
    userAgent?: string,
  ) {
    const token = randomBytes(32).toString('base64url');
    const expiresAt = new Date(Date.now() + 24 * 60 * 60 * 1000);
    const ticket = await this.prisma.temporaryClinicianTicket.create({
      data: {
        clinicianName: dto.clinicianName.trim(),
        clinicianEmail: dto.clinicianEmail.trim().toLowerCase(),
        roleName: dto.role,
        tokenHash: await argon2.hash(token),
        expiresAt,
        createdById: actorId,
      },
    });
    await this.prisma.auditLog.create({
      data: {
        actorId,
        action: AuditAction.CREATE,
        entity: 'TemporaryClinicianTicket',
        entityId: ticket.id,
        ipAddress,
        userAgent,
        metadata: { role: dto.role, expiresAt },
      },
    });
    return {
      ticket: token,
      clinicianName: ticket.clinicianName,
      clinicianEmail: ticket.clinicianEmail,
      role: ticket.roleName,
      expiresAt,
    };
  }

  async findAll(
    query: QueryUsersDto,
    actorId?: string,
    ipAddress?: string,
    userAgent?: string,
  ): Promise<PaginatedUsers> {
    const page = query.page ?? 1;
    const limit = query.limit ?? 10;
    const skip = (page - 1) * limit;

    const where: Prisma.UserWhereInput = {
      deletedAt: null,
    };

    if (query.status) {
      where.status = query.status;
    }

    if (query.role) {
      where.roles = {
        some: {
          role: {
            name: query.role,
          },
        },
      };
    }

    if (query.search) {
      where.OR = [
        { email: { contains: query.search } },
        { displayName: { contains: query.search } },
        { patient: { patientNumber: { contains: query.search } } },
      ];
    }

    const [users, total] = await Promise.all([
      this.prisma.user.findMany({
        where,
        skip,
        take: limit,
        include: {
          patient: { select: { patientNumber: true, firstName: true, lastName: true, type: true } },
          roles: {
            include: {
              role: true,
            },
          },
        },
        orderBy: { createdAt: 'desc' },
      }),
      this.prisma.user.count({ where }),
    ]);

    const data = users.map((user) => this.toSafeUser(user));

    if (actorId) {
      await this.prisma.auditLog.create({
        data: {
          actorId,
          action: 'LIST_USERS',
          entity: 'User',
          ipAddress,
          userAgent,
          metadata: { page, limit, total },
        },
      });
    }

    return {
      data,
      meta: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit),
      },
    };
  }

  async findRoles() {
    const roles = await this.prisma.role.findMany({
      include: {
        permissions: { include: { permission: true } },
        _count: { select: { users: true } },
      },
      orderBy: { name: 'asc' },
    });
    return roles.map((role) => ({
      ...role,
      permissions: role.permissions.filter(({ permission }) =>
        ROLE_PERMISSIONS[role.name as UserRole]?.some((key) => key === permission.key),
      ),
    }));
  }

  async findOne(id: string, actorId?: string, ipAddress?: string, userAgent?: string) {
    const user = await this.prisma.user.findUnique({
      where: { id },
      include: {
        patient: { select: { patientNumber: true, firstName: true, lastName: true, type: true } },
        roles: {
          include: {
            role: true,
          },
        },
      },
    });

    if (!user || user.deletedAt !== null) {
      throw new NotFoundException('User not found.');
    }

    if (actorId) {
      await this.prisma.auditLog.create({
        data: {
          actorId,
          action: 'VIEW_USER',
          entity: 'User',
          entityId: id,
          ipAddress,
          userAgent,
        },
      });
    }

    return this.toSafeUser(user);
  }

  async create(dto: CreateUserDto, actorId: string, ipAddress?: string, userAgent?: string) {
    if (dto.role === UserRole.DOCTOR || dto.role === UserRole.DENTIST) {
      throw new BadRequestException(
        'Doctor and dentist accounts must be provisioned through the nurse clinician workflow.',
      );
    }

    const existing = await this.prisma.user.findUnique({
      where: { email: dto.email },
    });

    if (existing) {
      throw new DuplicateRecordException('Email already in use.');
    }

    const role = await this.prisma.role.findUnique({
      where: { name: dto.role },
    });

    if (!role) {
      throw new BadRequestException('Invalid role.');
    }

    const passwordHash = await argon2.hash(dto.password);

    const user = await this.prisma.user.create({
      data: {
        email: dto.email,
        passwordHash,
        displayName: dto.displayName,
        status: 'ACTIVE',
        roles: {
          create: {
            roleId: role.id,
          },
        },
      },
      include: {
        roles: {
          include: {
            role: true,
          },
        },
      },
    });

    await this.prisma.auditLog.create({
      data: {
        actorId,
        action: 'CREATE_USER',
        entity: 'User',
        entityId: user.id,
        ipAddress,
        userAgent,
        metadata: { role: dto.role },
      },
    });

    return this.toSafeUser(user);
  }

  async update(
    id: string,
    dto: UpdateUserDto,
    actorId: string,
    ipAddress?: string,
    userAgent?: string,
  ) {
    return this.prisma.$transaction(
      async (tx) => {
        const user = await tx.user.findUnique({
          where: { id },
          include: { roles: { include: { role: true } } },
        });

        if (!user || user.deletedAt !== null) {
          throw new NotFoundException('User not found.');
        }

        if (dto.email && dto.email !== user.email) {
          const existing = await tx.user.findUnique({
            where: { email: dto.email },
          });

          if (existing && existing.id !== id) {
            throw new DuplicateRecordException('Email already in use.');
          }
        }

        if (dto.status && dto.status !== UserStatus.ACTIVE) {
          await this.ensureAdministratorAccess(tx, user, actorId);
        }
        const updated = await tx.user.update({
          where: { id },
          data: {
            ...(dto.email && { email: dto.email }),
            ...(dto.displayName && { displayName: dto.displayName }),
            ...(dto.status && { status: dto.status }),
          },
          include: {
            roles: {
              include: {
                role: true,
              },
            },
          },
        });

        if (dto.status && dto.status !== user.status) {
          await tx.refreshToken.updateMany({
            where: { userId: id, revokedAt: null },
            data: { revokedAt: new Date() },
          });
        }
        await tx.auditLog.create({
          data: {
            actorId,
            action: dto.status && dto.status !== user.status ? 'STATUS_CHANGE' : 'UPDATE_USER',
            entity: 'User',
            entityId: id,
            ipAddress,
            userAgent,
            metadata: {
              changes: Object.keys(dto),
              ...(dto.status && { previousStatus: user.status, newStatus: dto.status }),
            },
          },
        });

        return this.toSafeUser(updated);
      },
      { isolationLevel: Prisma.TransactionIsolationLevel.Serializable },
    );
  }

  async softDelete(id: string, actorId: string, ipAddress?: string, userAgent?: string) {
    return this.prisma.$transaction(
      async (tx) => {
        const user = await tx.user.findUnique({
          where: { id },
          include: { roles: { include: { role: true } } },
        });

        if (!user || user.deletedAt !== null) {
          throw new NotFoundException('User not found.');
        }

        await this.ensureAdministratorAccess(tx, user, actorId);
        await tx.user.update({
          where: { id },
          data: {
            deletedAt: new Date(),
            status: 'INACTIVE',
          },
        });

        await tx.refreshToken.updateMany({
          where: { userId: id, revokedAt: null },
          data: { revokedAt: new Date() },
        });
        await tx.auditLog.create({
          data: {
            actorId,
            action: 'DELETE_USER',
            entity: 'User',
            entityId: id,
            ipAddress,
            userAgent,
          },
        });

        return { message: 'User deleted successfully.' };
      },
      { isolationLevel: Prisma.TransactionIsolationLevel.Serializable },
    );
  }

  async assignRole(
    userId: string,
    roleName: string,
    actorId: string,
    ipAddress?: string,
    userAgent?: string,
  ) {
    return this.prisma.$transaction(
      async (tx) => {
        const user = await tx.user.findUnique({
          where: { id: userId },
          include: {
            roles: {
              include: {
                role: true,
              },
            },
          },
        });

        if (!user || user.deletedAt !== null) {
          throw new NotFoundException('User not found.');
        }

        const role = await tx.role.findUnique({
          where: { name: roleName },
        });

        if (!role) {
          throw new BadRequestException('Invalid role.');
        }

        if (user.roles.length === 1 && user.roles[0].role.name === roleName)
          return this.toSafeUser(user);
        if (roleName !== UserRole.ADMINISTRATOR)
          await this.ensureAdministratorAccess(tx, user, actorId);
        if (
          roleName === UserRole.DOCTOR ||
          roleName === UserRole.DENTIST ||
          user.isTemporary ||
          user.roles.some(
            ({ role }) => role.name === UserRole.DOCTOR || role.name === UserRole.DENTIST,
          )
        ) {
          throw new BadRequestException(
            'Clinician accounts must use the clinician provisioning workflow.',
          );
        }
        if (
          user.patientId ||
          roleName === UserRole.STUDENT ||
          roleName === UserRole.FACULTY_STAFF ||
          user.roles.some(
            ({ role }) => role.name === UserRole.STUDENT || role.name === UserRole.FACULTY_STAFF,
          )
        ) {
          throw new BadRequestException(
            'Patient account roles must be managed through patient provisioning.',
          );
        }
        await tx.userRole.deleteMany({
          where: { userId },
        });

        await tx.userRole.create({
          data: {
            userId,
            roleId: role.id,
          },
        });

        const updatedUser = await tx.user.findUnique({
          where: { id: userId },
          include: {
            roles: {
              include: {
                role: true,
              },
            },
          },
        });

        const previousRole = user.roles[0]?.role?.name;

        await tx.refreshToken.updateMany({
          where: { userId, revokedAt: null },
          data: { revokedAt: new Date() },
        });
        await tx.auditLog.create({
          data: {
            actorId,
            action: previousRole && previousRole !== roleName ? 'ROLE_CHANGE' : 'ASSIGN_ROLE',
            entity: 'User',
            entityId: userId,
            ipAddress,
            userAgent,
            metadata: {
              previousRole: previousRole ?? null,
              newRole: roleName,
            },
          },
        });

        if (!updatedUser) {
          throw new NotFoundException('User not found after role assignment.');
        }

        return this.toSafeUser(updatedUser);
      },
      { isolationLevel: Prisma.TransactionIsolationLevel.Serializable },
    );
  }

  private async ensureAdministratorAccess(
    tx: Prisma.TransactionClient,
    user: { id: string; status: UserStatus; roles: { role: { name: string } }[] },
    actorId: string,
  ) {
    if (user.id === actorId)
      throw new ForbiddenException('You cannot remove your own administrator access.');
    if (
      user.status !== UserStatus.ACTIVE ||
      !user.roles.some(({ role }) => role.name === UserRole.ADMINISTRATOR)
    )
      return;
    const otherAdmins = await tx.user.count({
      where: {
        id: { not: user.id },
        status: UserStatus.ACTIVE,
        deletedAt: null,
        roles: { some: { role: { name: UserRole.ADMINISTRATOR } } },
      },
    });
    if (!otherAdmins)
      throw new ConflictException(
        'At least one active administrator must remain. Activate another administrator first.',
      );
  }

  async activity(id: string, page = 1) {
    await this.findOne(id);
    const where: Prisma.AuditLogWhereInput = { entity: 'User', entityId: id };
    const [data, total] = await Promise.all([
      this.prisma.auditLog.findMany({
        where,
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
        skip: (page - 1) * 20,
        take: 20,
        select: {
          id: true,
          action: true,
          createdAt: true,
          metadata: true,
          actor: { select: { displayName: true } },
        },
      }),
      this.prisma.auditLog.count({ where }),
    ]);
    return {
      data: data.map(({ metadata, ...entry }) => {
        const details =
          metadata && typeof metadata === 'object' && !Array.isArray(metadata) ? metadata : {};
        const previous =
          entry.action === 'STATUS_CHANGE' ? details.previousStatus : details.previousRole;
        const next = entry.action === 'STATUS_CHANGE' ? details.newStatus : details.newRole;
        return {
          ...entry,
          previous: typeof previous === 'string' ? previous : null,
          next: typeof next === 'string' ? next : null,
        };
      }),
      total,
      page,
      totalPages: Math.ceil(total / 20),
    };
  }

  async resetPassword(
    id: string,
    password: string,
    actorId: string,
    ipAddress?: string,
    userAgent?: string,
  ) {
    const passwordHash = await argon2.hash(password);
    return this.prisma.$transaction(async (tx) => {
      const user = await tx.user.findUnique({ where: { id } });
      if (!user || user.deletedAt) throw new NotFoundException('User not found.');
      await tx.user.update({
        where: { id },
        data: { passwordHash, passwordResetTokenHash: null, passwordResetExpiresAt: null },
      });
      await tx.refreshToken.updateMany({
        where: { userId: id, revokedAt: null },
        data: { revokedAt: new Date() },
      });
      await notifyAccount(tx, id, 'PASSWORD_RESET');
      await tx.auditLog.create({
        data: {
          actorId,
          action: 'PASSWORD_RESET',
          entity: 'User',
          entityId: id,
          ipAddress,
          userAgent,
        },
      });
      return { message: 'Password reset successfully.' };
    });
  }

  private toSafeUser(user: {
    id: string;
    email: string;
    displayName: string;
    status: UserStatus;
    patientId?: string | null;
    patient?: SafeUser['patient'];
    isTemporary?: boolean;
    createdAt: Date;
    updatedAt: Date;
    roles: { role: { id: string; name: string } }[];
  }): SafeUser {
    return {
      id: user.id,
      email: user.email,
      displayName: user.displayName,
      status: user.status,
      patientId: user.patientId ?? null,
      patient: user.patient,
      isTemporary: user.isTemporary ?? false,
      roles: user.roles.map((entry) => ({ id: entry.role.id, name: entry.role.name })),
      createdAt: user.createdAt,
      updatedAt: user.updatedAt,
    };
  }
}
