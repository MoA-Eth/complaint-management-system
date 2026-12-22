import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { Prisma, type StaffUser } from '../../generated/prisma/index.js';
import { AuditService } from '../audit/audit.service.js';
import type { StaffPrincipal } from '../auth/auth.decorators.js';
import { UNIT_ROLES } from '../auth/permissions.js';
import { normalizeEmail } from '../auth/auth.service.js';
import { generateTemporaryPassword, hashPassword } from '../auth/password.js';
import { pageWindow, type Page } from '../common/paging.js';
import type { RequestMeta } from '../common/request-meta.js';
import { validationFailed } from '../common/validation.js';
import { PrismaService } from '../prisma/prisma.service.js';
import type { CreateUserDto, ListUsersDto, UpdateUserDto } from './dto/user.dto.js';

export interface UserListItem {
  id: string;
  email: string;
  fullName: string;
  role: StaffUser['role'];
  /** Position, e.g. "Legal officer". */
  jobTitle: string | null;
  /** Case officers' work unit. */
  workUnitId: string | null;
  isActive: boolean;
  mustChangePassword: boolean;
  lockedUntil: string | null;
  lastLoginAt: string | null;
  /** When the user asked on the sign-in page for a new password; null if they have not. */
  resetRequestedAt: string | null;
  createdAt: string;
}

export interface UserWithTemporaryPassword {
  user: UserListItem;
  /** Shown to the administrator once, to hand to the user. Never stored. */
  temporaryPassword: string;
}

const toItem = (user: StaffUser, now = new Date()): UserListItem => ({
  id: user.id,
  email: user.email,
  fullName: user.fullName,
  role: user.role,
  jobTitle: user.jobTitle,
  workUnitId: user.workUnitId,
  isActive: user.isActive,
  mustChangePassword: user.mustChangePassword,
  lockedUntil: user.lockedUntil && user.lockedUntil > now ? user.lockedUntil.toISOString() : null,
  lastLoginAt: user.lastLoginAt?.toISOString() ?? null,
  resetRequestedAt: user.isActive ? (user.resetRequestedAt?.toISOString() ?? null) : null,
  createdAt: user.createdAt.toISOString(),
});

@Injectable()
export class UsersService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  /** Staff accounts, active first then by name, with search and filters. */
  async list(query: ListUsersDto): Promise<Page<UserListItem>> {
    const now = new Date();
    const where: Prisma.StaffUserWhereInput = {};
    if (query.q) {
      const text = { contains: query.q, mode: 'insensitive' as const };
      where.OR = [{ fullName: text }, { email: text }];
    }
    if (query.role) where.role = query.role;
    switch (query.status) {
      case 'active':
        where.isActive = true;
        break;
      case 'disabled':
        where.isActive = false;
        break;
      case 'locked':
        where.isActive = true;
        where.lockedUntil = { gt: now };
        break;
      case 'awaiting_password':
        where.isActive = true;
        where.mustChangePassword = true;
        break;
      case 'reset_requested':
        where.isActive = true;
        where.resetRequestedAt = { not: null };
        break;
      case undefined:
        break;
    }

    const [total, users] = await this.prisma.$transaction([
      this.prisma.staffUser.count({ where }),
      this.prisma.staffUser.findMany({
        where,
        orderBy: [{ isActive: 'desc' }, { fullName: 'asc' }, { id: 'asc' }],
        ...pageWindow(query),
      }),
    ]);
    return {
      items: users.map((user) => toItem(user, now)),
      total,
      page: query.page,
      pageSize: query.pageSize,
    };
  }

  /**
   * Creates an account with a temporary password the user must change at first sign-in.
   * `actor` is null when created from the command line (the first administrator).
   */
  async create(
    dto: CreateUserDto,
    actor: StaffPrincipal | null,
    meta?: RequestMeta,
  ): Promise<UserWithTemporaryPassword> {
    const email = normalizeEmail(dto.email);
    const workUnitId = await this.unitFor(dto.role, dto.workUnitId);
    const temporaryPassword = generateTemporaryPassword();
    const passwordHash = await hashPassword(temporaryPassword);

    try {
      const user = await this.prisma.$transaction(async (tx) => {
        const created = await tx.staffUser.create({
          data: {
            email,
            fullName: dto.fullName,
            role: dto.role,
            jobTitle: dto.jobTitle ?? null,
            workUnitId,
            passwordHash,
            mustChangePassword: true,
          },
        });
        await this.audit.record(tx, {
          actorType: actor ? 'STAFF' : 'SYSTEM',
          actorId: actor?.id ?? null,
          action: 'user.created',
          entityType: 'staff_user',
          entityId: created.id,
          after: {
            email,
            fullName: dto.fullName,
            role: dto.role,
            jobTitle: dto.jobTitle ?? '',
            workUnitId,
          },
          meta,
        });
        return created;
      });
      return { user: toItem(user), temporaryPassword };
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
        throw validationFailed({ email: ['There is already a user with this email address'] });
      }
      throw error;
    }
  }

  async update(
    id: string,
    dto: UpdateUserDto,
    actor: StaffPrincipal,
    meta: RequestMeta,
  ): Promise<UserListItem> {
    return this.prisma.$transaction(async (tx) => {
      const user = await tx.staffUser.findUnique({ where: { id } });
      if (!user) throw userNotFound();

      const roleChanges = dto.role !== undefined && dto.role !== user.role;
      const deactivates = dto.isActive === false && user.isActive;
      if (id === actor.id && (roleChanges || deactivates)) {
        throw new BadRequestException({
          code: 'CANNOT_CHANGE_OWN_ACCESS',
          message: 'You cannot change your own role or disable your own account.',
        });
      }
      // There must always be someone who can manage users.
      if (user.role === 'ADMIN' && user.isActive && (roleChanges || deactivates)) {
        // Lock the active administrators so two admins demoting each other at the same moment
        // cannot both succeed and leave nobody in charge.
        const admins = await tx.$queryRaw<{ id: string }[]>`
          SELECT "id" FROM "staff_user"
          WHERE "role" = 'ADMIN' AND "is_active" = true
          FOR UPDATE`;
        const otherAdmins = admins.filter((admin) => admin.id !== id).length;
        if (otherAdmins === 0) {
          throw new BadRequestException({
            code: 'LAST_ADMIN',
            message:
              'This is the only active administrator. Make someone else an administrator first.',
          });
        }
      }

      const changes: Prisma.StaffUserUpdateInput = {};
      const before: Record<string, Prisma.InputJsonValue> = {};
      const after: Record<string, Prisma.InputJsonValue> = {};
      if (dto.fullName !== undefined && dto.fullName !== user.fullName) {
        changes.fullName = dto.fullName;
        before.fullName = user.fullName;
        after.fullName = dto.fullName;
      }
      if (dto.jobTitle !== undefined && dto.jobTitle !== user.jobTitle) {
        changes.jobTitle = dto.jobTitle;
        before.jobTitle = user.jobTitle ?? '';
        after.jobTitle = dto.jobTitle ?? '';
      }
      if (roleChanges && dto.role) {
        changes.role = dto.role;
        before.role = user.role;
        after.role = dto.role;
      }
      const role = dto.role ?? user.role;
      const unitGiven = dto.workUnitId !== undefined || dto.role !== undefined;
      if (unitGiven) {
        const workUnitId = await this.unitFor(
          role,
          dto.workUnitId !== undefined ? dto.workUnitId : user.workUnitId,
          tx,
        );
        if (workUnitId !== user.workUnitId) {
          changes.workUnit = workUnitId ? { connect: { id: workUnitId } } : { disconnect: true };
          before.workUnitId = user.workUnitId ?? '';
          after.workUnitId = workUnitId ?? '';
        }
      }
      if (dto.isActive !== undefined && dto.isActive !== user.isActive) {
        changes.isActive = dto.isActive;
        before.isActive = user.isActive;
        after.isActive = dto.isActive;
      }
      if (Object.keys(changes).length === 0) return toItem(user);

      const updated = await tx.staffUser.update({ where: { id }, data: changes });
      // A disabled user, or one whose role changed, signs in again with the new access.
      if (deactivates || roleChanges) await tx.staffSession.deleteMany({ where: { userId: id } });
      await this.audit.record(tx, {
        actorType: 'STAFF',
        actorId: actor.id,
        action: 'user.updated',
        entityType: 'staff_user',
        entityId: id,
        before,
        after,
        meta,
      });
      return toItem(updated);
    });
  }

  /** New temporary password; also unlocks the account and signs out its sessions. */
  async resetPassword(
    id: string,
    actor: StaffPrincipal,
    meta: RequestMeta,
  ): Promise<UserWithTemporaryPassword> {
    if (id === actor.id) {
      throw new BadRequestException({
        code: 'RESET_OWN_PASSWORD',
        message: 'Use "Change password" to change your own password.',
      });
    }
    const temporaryPassword = generateTemporaryPassword();
    const passwordHash = await hashPassword(temporaryPassword);
    const user = await this.prisma.$transaction(async (tx) => {
      const existing = await tx.staffUser.findUnique({ where: { id }, select: { id: true } });
      if (!existing) throw userNotFound();
      const updated = await tx.staffUser.update({
        where: { id },
        data: {
          passwordHash,
          mustChangePassword: true,
          failedLoginAttempts: 0,
          lockedUntil: null,
          resetRequestedAt: null,
        },
      });
      await tx.staffSession.deleteMany({ where: { userId: id } });
      await this.audit.record(tx, {
        actorType: 'STAFF',
        actorId: actor.id,
        action: 'user.password_reset',
        entityType: 'staff_user',
        entityId: id,
        meta,
      });
      return updated;
    });
    return { user: toItem(user), temporaryPassword };
  }

  /** Case officers need an active work unit; other roles have none. */
  private async unitFor(
    role: StaffUser['role'],
    workUnitId: string | null | undefined,
    tx: Prisma.TransactionClient = this.prisma,
  ): Promise<string | null> {
    if (!UNIT_ROLES.includes(role)) return null;
    if (!workUnitId) {
      throw validationFailed({ workUnitId: ['Choose the department this person belongs to'] });
    }
    const unit = await tx.workUnit.findFirst({ where: { id: workUnitId, isActive: true } });
    if (!unit) throw validationFailed({ workUnitId: ['Choose an active department'] });
    return unit.id;
  }
}

function userNotFound(): NotFoundException {
  return new NotFoundException({ code: 'USER_NOT_FOUND', message: 'User not found.' });
}
