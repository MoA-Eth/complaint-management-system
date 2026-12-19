import { Injectable, NotFoundException } from '@nestjs/common';
import type { Prisma, WorkUnit } from '../../generated/prisma/index.js';
import { AuditService } from '../audit/audit.service.js';
import type { StaffPrincipal } from '../auth/auth.decorators.js';
import type { LocalizedName } from '../categories/categories.service.js';
import { codeFromName } from '../categories/category-admin.service.js';
import type { RequestMeta } from '../common/request-meta.js';
import { PrismaService } from '../prisma/prisma.service.js';
import type { CreateWorkUnitDto, UpdateWorkUnitDto } from './dto/work-unit.dto.js';

export interface PublicWorkUnit {
  id: string;
  code: string;
  name: LocalizedName;
}

export interface AdminWorkUnit extends PublicWorkUnit {
  isActive: boolean;
  sortOrder: number;
  /** Reports saying it happened here (question 2). */
  reportCount: number;
}

const order = [{ sortOrder: 'asc' as const }, { nameEn: 'asc' as const }];

const SNAPSHOT_FIELDS = ['code', 'nameEn', 'nameAm', 'isActive', 'sortOrder'] as const;

function snapshot(unit: WorkUnit): Pick<WorkUnit, (typeof SNAPSHOT_FIELDS)[number]> {
  return {
    code: unit.code,
    nameEn: unit.nameEn,
    nameAm: unit.nameAm,
    isActive: unit.isActive,
    sortOrder: unit.sortOrder,
  };
}

/** The Ministry's work units, managed under Settings (BRD section 8). */
@Injectable()
export class WorkUnitsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  /** Active work units for the public form, in display order. */
  async listPublic(): Promise<PublicWorkUnit[]> {
    const units = await this.prisma.workUnit.findMany({
      where: { isActive: true },
      orderBy: order,
    });
    return units.map((unit) => ({
      id: unit.id,
      code: unit.code,
      name: { en: unit.nameEn, am: unit.nameAm },
    }));
  }

  /** The work unit if a report can name it (it exists and is active), otherwise null. */
  async findActive(id: string): Promise<WorkUnit | null> {
    const unit = await this.prisma.workUnit.findUnique({ where: { id } });
    return unit?.isActive ? unit : null;
  }

  /** Every work unit, active or not, with how many reports name it. */
  async listAll(): Promise<AdminWorkUnit[]> {
    const [units, counts] = await Promise.all([
      this.prisma.workUnit.findMany({ orderBy: order }),
      this.prisma.complaint.groupBy({ by: ['workUnitId'], _count: { _all: true } }),
    ]);
    const countById = new Map(counts.map((row) => [row.workUnitId, row._count._all]));
    return units.map((unit) => ({
      id: unit.id,
      code: unit.code,
      name: { en: unit.nameEn, am: unit.nameAm },
      isActive: unit.isActive,
      sortOrder: unit.sortOrder,
      reportCount: countById.get(unit.id) ?? 0,
    }));
  }

  async create(dto: CreateWorkUnitDto, actor: StaffPrincipal, meta: RequestMeta) {
    return this.prisma.$transaction(async (tx) => {
      // Codes are stable keys for integrations; make one from the name and keep it unique.
      const base = codeFromName(dto.nameEn);
      const taken = new Set(
        (
          await tx.workUnit.findMany({
            where: { code: { startsWith: base } },
            select: { code: true },
          })
        ).map((row) => row.code),
      );
      let code = base;
      for (let n = 2; taken.has(code); n++) code = `${base}_${n}`;

      const created = await tx.workUnit.create({
        data: {
          code,
          nameEn: dto.nameEn,
          nameAm: dto.nameAm ?? null,
          sortOrder: dto.sortOrder ?? 0,
        },
      });
      await this.audit.record(tx, {
        actorType: 'STAFF',
        actorId: actor.id,
        action: 'work_unit.created',
        entityType: 'work_unit',
        entityId: created.id,
        after: snapshot(created),
        meta,
      });
      return { id: created.id, code: created.code };
    });
  }

  async update(id: string, dto: UpdateWorkUnitDto, actor: StaffPrincipal, meta: RequestMeta) {
    return this.prisma.$transaction(async (tx) => {
      const unit = await tx.workUnit.findUnique({ where: { id } });
      if (!unit) {
        throw new NotFoundException({
          code: 'WORK_UNIT_NOT_FOUND',
          message: 'Work unit not found.',
        });
      }
      const data: Prisma.WorkUnitUpdateInput = {};
      if (dto.nameEn !== undefined) data.nameEn = dto.nameEn;
      if (dto.nameAm !== undefined) data.nameAm = dto.nameAm;
      if (dto.isActive !== undefined) data.isActive = dto.isActive;
      if (dto.sortOrder !== undefined) data.sortOrder = dto.sortOrder;

      const updated = await tx.workUnit.update({ where: { id }, data });
      const before = snapshot(unit);
      const after = snapshot(updated);
      const changed = SNAPSHOT_FIELDS.filter((key) => before[key] !== after[key]);
      if (changed.length > 0) {
        await this.audit.record(tx, {
          actorType: 'STAFF',
          actorId: actor.id,
          action: 'work_unit.updated',
          entityType: 'work_unit',
          entityId: id,
          before: Object.fromEntries(changed.map((key) => [key, before[key]])),
          after: Object.fromEntries(changed.map((key) => [key, after[key]])),
          meta,
        });
      }
      return { id: updated.id, code: updated.code };
    });
  }
}
