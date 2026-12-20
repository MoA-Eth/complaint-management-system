import { Injectable } from '@nestjs/common';
import type { StaffPermission, StaffRole } from '../../generated/prisma/index.js';
import { AuditService } from '../audit/audit.service.js';
import type { RequestMeta } from '../common/request-meta.js';
import { PrismaService } from '../prisma/prisma.service.js';
import type { StaffPrincipal } from './auth.decorators.js';
import {
  ADMIN_PERMISSIONS,
  CONFIGURABLE_ROLES,
  LOCKED_PERMISSIONS,
  PERMISSIONS,
} from './permissions.js';

export type PermissionMatrix = Record<StaffRole, StaffPermission[]>;

export interface RolePermissionsView {
  /** In display order. */
  permissions: StaffPermission[];
  roles: { role: StaffRole; granted: StaffPermission[]; locked: StaffPermission[] }[];
}

/** Re-read at least this often, in case another server instance changed the permissions. */
const CACHE_MS = 30_000;

const sorted = (list: Iterable<StaffPermission>) => PERMISSIONS.filter((p) => new Set(list).has(p));

/** What each role may do (US-047), cached because every request needs it. */
@Injectable()
export class RolePermissionsService {
  private cache: { matrix: PermissionMatrix; loadedAt: number } | null = null;

  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  async forRole(role: StaffRole): Promise<StaffPermission[]> {
    return (await this.matrix())[role];
  }

  /** Roles that have this permission (administrators included when they always have it). */
  async rolesWith(permission: StaffPermission): Promise<StaffRole[]> {
    const matrix = await this.matrix();
    return (['ADMIN', ...CONFIGURABLE_ROLES] as const).filter((role) =>
      matrix[role].includes(permission),
    );
  }

  async view(): Promise<RolePermissionsView> {
    const matrix = await this.matrix();
    return {
      permissions: PERMISSIONS,
      roles: (['ADMIN', ...CONFIGURABLE_ROLES] as StaffRole[]).map((role) => ({
        role,
        granted: matrix[role],
        locked: role === 'ADMIN' ? PERMISSIONS : (LOCKED_PERMISSIONS[role] ?? []),
      })),
    };
  }

  /** Replaces the permissions of every configurable role. Locked ones are always kept. */
  async update(
    next: Partial<Record<StaffRole, StaffPermission[]>>,
    actor: StaffPrincipal,
    meta: RequestMeta,
  ): Promise<RolePermissionsView> {
    await this.prisma.$transaction(async (tx) => {
      const before = this.toMatrix(await tx.rolePermission.findMany());
      const after = { ...before };
      for (const role of CONFIGURABLE_ROLES) {
        const wanted = next[role];
        if (wanted) after[role] = sorted([...wanted, ...(LOCKED_PERMISSIONS[role] ?? [])]);
      }
      const changed = CONFIGURABLE_ROLES.filter(
        (role) => before[role].join() !== after[role].join(),
      );
      if (changed.length === 0) return;

      await tx.rolePermission.deleteMany({ where: { role: { in: changed } } });
      await tx.rolePermission.createMany({
        data: changed.flatMap((role) => after[role].map((permission) => ({ role, permission }))),
      });
      await this.audit.record(tx, {
        actorType: 'STAFF',
        actorId: actor.id,
        action: 'permissions.updated',
        entityType: 'role_permission',
        entityId: 'all',
        before: Object.fromEntries(changed.map((role) => [role, before[role]])),
        after: Object.fromEntries(changed.map((role) => [role, after[role]])),
        meta,
      });
    });
    this.cache = null;
    return this.view();
  }

  private async matrix(): Promise<PermissionMatrix> {
    if (this.cache && Date.now() - this.cache.loadedAt < CACHE_MS) return this.cache.matrix;
    const matrix = this.toMatrix(await this.prisma.rolePermission.findMany());
    this.cache = { matrix, loadedAt: Date.now() };
    return matrix;
  }

  private toMatrix(rows: { role: StaffRole; permission: StaffPermission }[]): PermissionMatrix {
    const matrix: PermissionMatrix = {
      ADMIN: ADMIN_PERMISSIONS,
      OFFICER: [],
      INVESTIGATOR: [],
      AUDITOR: [],
      VIEWER: [],
      LAWYER: [],
      COMMITTEE: [],
    };
    for (const role of CONFIGURABLE_ROLES) {
      matrix[role] = sorted([
        ...rows.filter((row) => row.role === role).map((row) => row.permission),
        ...(LOCKED_PERMISSIONS[role] ?? []),
      ]);
    }
    return matrix;
  }
}
