import { Injectable, NotFoundException } from '@nestjs/common';
import type { Prisma, Priority } from '../../generated/prisma/index.js';
import { AuditService } from '../audit/audit.service.js';
import type { StaffPrincipal } from '../auth/auth.decorators.js';
import type { RequestMeta } from '../common/request-meta.js';
import { validationFailed } from '../common/validation.js';
import { PrismaService } from '../prisma/prisma.service.js';
import type { AddHolidayDto, UpdateServiceLevelsDto } from './service-levels.dto.js';
import { addWorkingDays } from './working-days.js';

export const PRIORITIES: Priority[] = ['CRITICAL', 'HIGH', 'MEDIUM', 'LOW'];
/** Used if the table were ever empty: the BRD's example targets. */
const FALLBACK_DAYS: Record<Priority, number> = { CRITICAL: 1, HIGH: 3, MEDIUM: 7, LOW: 15 };

export type ServiceLevels = Record<Priority, number>;
export interface Holiday {
  date: string;
  name: string;
}

type Db = Prisma.TransactionClient | PrismaService;

@Injectable()
export class ServiceLevelsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  async levels(db: Db = this.prisma): Promise<ServiceLevels> {
    const rows = await db.serviceLevel.findMany();
    const result = { ...FALLBACK_DAYS };
    for (const row of rows) result[row.priority] = row.resolutionDays;
    return result;
  }

  async updateLevels(
    dto: UpdateServiceLevelsDto,
    actor: StaffPrincipal,
    meta: RequestMeta,
  ): Promise<ServiceLevels> {
    return this.prisma.$transaction(async (tx) => {
      const before = await this.levels(tx);
      for (const priority of PRIORITIES) {
        await tx.serviceLevel.upsert({
          where: { priority },
          create: { priority, resolutionDays: dto[priority] },
          update: { resolutionDays: dto[priority] },
        });
      }
      const after = await this.levels(tx);
      await this.audit.record(tx, {
        actorType: 'STAFF',
        actorId: actor.id,
        action: 'service_levels.updated',
        entityType: 'service_level',
        entityId: 'all',
        before,
        after,
        meta,
      });
      return after;
    });
  }

  async holidays(): Promise<Holiday[]> {
    const rows = await this.prisma.publicHoliday.findMany({ orderBy: { date: 'asc' } });
    return rows.map((row) => ({ date: row.date.toISOString().slice(0, 10), name: row.name }));
  }

  async addHoliday(dto: AddHolidayDto, actor: StaffPrincipal, meta: RequestMeta): Promise<Holiday> {
    const date = new Date(`${dto.date}T00:00:00.000Z`);
    return this.prisma.$transaction(async (tx) => {
      if (await tx.publicHoliday.findUnique({ where: { date } })) {
        throw validationFailed({ date: ['This date is already a holiday'] });
      }
      await tx.publicHoliday.create({ data: { date, name: dto.name } });
      await this.audit.record(tx, {
        actorType: 'STAFF',
        actorId: actor.id,
        action: 'holiday.added',
        entityType: 'public_holiday',
        entityId: dto.date,
        after: { date: dto.date, name: dto.name },
        meta,
      });
      return { date: dto.date, name: dto.name };
    });
  }

  async removeHoliday(day: string, actor: StaffPrincipal, meta: RequestMeta): Promise<void> {
    const date = new Date(`${day}T00:00:00.000Z`);
    await this.prisma.$transaction(async (tx) => {
      const holiday = await tx.publicHoliday.findUnique({ where: { date } });
      if (!holiday) {
        throw new NotFoundException({ code: 'HOLIDAY_NOT_FOUND', message: 'Holiday not found.' });
      }
      await tx.publicHoliday.delete({ where: { date } });
      await this.audit.record(tx, {
        actorType: 'STAFF',
        actorId: actor.id,
        action: 'holiday.removed',
        entityType: 'public_holiday',
        entityId: day,
        before: { date: day, name: holiday.name },
        meta,
      });
    });
  }

  /** When a case of this priority, counted from `from`, should be resolved. */
  async dueDate(db: Db, priority: Priority, from: Date): Promise<Date> {
    const days = (await this.levels(db))[priority];
    const rows = await db.publicHoliday.findMany({
      where: { date: { gte: new Date(from.getTime() - 86_400_000) } },
      select: { date: true },
    });
    const holidays = new Set(rows.map((row) => row.date.toISOString().slice(0, 10)));
    return addWorkingDays(from, days, holidays);
  }
}
