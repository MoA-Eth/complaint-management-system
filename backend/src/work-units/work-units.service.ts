import { Injectable } from '@nestjs/common';
import type { WorkUnit } from '../../generated/prisma/index.js';
import type { LocalizedName } from '../categories/categories.service.js';
import { PrismaService } from '../prisma/prisma.service.js';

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

/** The Ministry's work units, read-only: the list changes only through a migration. */
@Injectable()
export class WorkUnitsService {
  constructor(private readonly prisma: PrismaService) {}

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
}
