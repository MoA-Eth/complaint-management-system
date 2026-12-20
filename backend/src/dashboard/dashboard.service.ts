import { Injectable } from '@nestjs/common';
import type { ComplaintChannel, ComplaintStatus, Prisma } from '../../generated/prisma/index.js';
import type { LocalizedName } from '../categories/categories.service.js';
import { addisDate, addisDayStart, DAY_MS } from '../common/addis-time.js';
import { PrismaService } from '../prisma/prisma.service.js';
import type { DashboardQueryDto } from './dashboard-query.dto.js';

/** Statuses where handling has ended; everything else counts as open. */
export const FINISHED_STATUSES: ComplaintStatus[] = [
  'RESOLVED',
  'CLOSED',
  'REJECTED',
  'WITHDRAWN',
  'DUPLICATE',
];

/** Days shown in the "received per day" chart, ending today. */
export const TREND_DAYS = 14;

export interface DashboardSummary {
  totals: {
    all: number;
    open: number;
    receivedToday: number;
    receivedLast7Days: number;
    anonymous: number;
  };
  byStatus: { status: ComplaintStatus; count: number }[];
  byChannel: { channel: ComplaintChannel; count: number }[];
  /**
   * Complaint categories. A report can name several, so these add up to more than the total.
   * Reports described only under "Other" have a null categoryId.
   */
  byTipType: { categoryId: string | null; name: LocalizedName | null; count: number }[];
  byWorkUnit: { workUnitId: string; name: LocalizedName; count: number }[];
  /** One entry per day (Addis Ababa calendar), oldest first. */
  receivedPerDay: { date: string; count: number }[];
  generatedAt: string;
}

/** Management and operational overview (FR-017). Officers and administrators see all complaints. */
@Injectable()
export class DashboardService {
  constructor(private readonly prisma: PrismaService) {}

  async summary(filters: DashboardQueryDto = {}, now = new Date()): Promise<DashboardSummary> {
    const base = whereFor(filters);
    const and = (extra: Prisma.ComplaintWhereInput): Prisma.ComplaintWhereInput => ({
      AND: [base, extra],
    });
    const today = addisDate(now);
    const todayStart = addisDayStart(today);
    const weekStart = new Date(todayStart.getTime() - 6 * DAY_MS);
    const trendStart = new Date(todayStart.getTime() - (TREND_DAYS - 1) * DAY_MS);

    const [all, open, receivedToday, receivedLast7Days, anonymous] = await Promise.all([
      this.prisma.complaint.count({ where: base }),
      this.prisma.complaint.count({ where: and({ status: { notIn: FINISHED_STATUSES } }) }),
      this.prisma.complaint.count({ where: and({ receivedAt: { gte: todayStart } }) }),
      this.prisma.complaint.count({ where: and({ receivedAt: { gte: weekStart } }) }),
      this.prisma.complaint.count({ where: and({ isAnonymous: true }) }),
    ]);

    const [byStatus, byChannel, byUnit, byType, otherOnly, perDay] = await Promise.all([
      this.prisma.complaint.groupBy({ by: ['status'], where: base, _count: { _all: true } }),
      this.prisma.complaint.groupBy({ by: ['channel'], where: base, _count: { _all: true } }),
      this.prisma.complaint.groupBy({ by: ['workUnitId'], where: base, _count: { _all: true } }),
      this.prisma.complaintTipType.groupBy({
        by: ['categoryId'],
        where: { complaint: base },
        _count: { _all: true },
      }),
      this.prisma.complaint.count({ where: and({ tipTypes: { none: {} } }) }),
      // Few enough rows for a fortnight that counting them here is simpler than filtered SQL.
      this.prisma.complaint.findMany({
        where: and({ receivedAt: { gte: trendStart } }),
        select: { receivedAt: true },
      }),
    ]);

    const [types, units] = await Promise.all([
      this.prisma.category.findMany({
        where: { id: { in: byType.map((row) => row.categoryId) } },
        select: { id: true, nameEn: true, nameAm: true },
      }),
      this.prisma.workUnit.findMany({
        where: { id: { in: byUnit.map((row) => row.workUnitId) } },
        select: { id: true, nameEn: true, nameAm: true },
      }),
    ]);
    const nameOf = (rows: { id: string; nameEn: string; nameAm: string | null }[]) => {
      const byId = new Map(rows.map((row) => [row.id, { en: row.nameEn, am: row.nameAm }]));
      return (id: string): LocalizedName => byId.get(id) ?? { en: '', am: null };
    };
    const typeName = nameOf(types);
    const unitName = nameOf(units);
    const countByDay = new Map<string, number>();
    for (const row of perDay) {
      const day = addisDate(row.receivedAt);
      countByDay.set(day, (countByDay.get(day) ?? 0) + 1);
    }

    const byCount = (a: { count: number }, b: { count: number }) => b.count - a.count;
    return {
      totals: { all, open, receivedToday, receivedLast7Days, anonymous },
      byStatus: byStatus
        .map((row) => ({ status: row.status, count: row._count._all }))
        .sort(byCount),
      byChannel: byChannel
        .map((row) => ({ channel: row.channel, count: row._count._all }))
        .sort(byCount),
      byTipType: [
        ...byType.map((row) => ({
          categoryId: row.categoryId,
          name: typeName(row.categoryId),
          count: row._count._all,
        })),
        ...(otherOnly > 0 ? [{ categoryId: null, name: null, count: otherOnly }] : []),
      ].sort(byCount),
      byWorkUnit: byUnit
        .map((row) => ({
          workUnitId: row.workUnitId,
          name: unitName(row.workUnitId),
          count: row._count._all,
        }))
        .sort(byCount),
      receivedPerDay: Array.from({ length: TREND_DAYS }, (_, i) => {
        const date = addisDate(new Date(trendStart.getTime() + i * DAY_MS));
        return { date, count: countByDay.get(date) ?? 0 };
      }),
      generatedAt: now.toISOString(),
    };
  }
}

/** The filters as a Prisma condition; dates are whole Addis Ababa days, both ends included. */
function whereFor(filters: DashboardQueryDto): Prisma.ComplaintWhereInput {
  const where: Prisma.ComplaintWhereInput = {};
  if (filters.from || filters.to) {
    where.receivedAt = {
      ...(filters.from ? { gte: addisDayStart(filters.from) } : {}),
      ...(filters.to ? { lt: new Date(addisDayStart(filters.to).getTime() + DAY_MS) } : {}),
    };
  }
  if (filters.workUnitId) where.workUnitId = filters.workUnitId;
  if (filters.channel) where.channel = filters.channel;
  if (filters.tipTypeId) where.tipTypes = { some: { categoryId: filters.tipTypeId } };
  return where;
}
