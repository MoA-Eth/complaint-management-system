import { Injectable } from '@nestjs/common';
import type {
  ComplaintChannel,
  ComplaintStatus,
  Prisma,
  Priority,
  ReportKind,
} from '../../generated/prisma/index.js';
import type { LocalizedName } from '../categories/categories.service.js';
import { addisDate, addisDayStart, DAY_MS } from '../common/addis-time.js';
import { pendingAppealWhere } from '../complaints/appeal.js';
import { dueSoonWhere, finishedAt, FINISHED_STATUSES, overdueWhere } from '../complaints/sla.js';
import { PrismaService } from '../prisma/prisma.service.js';
import type { DashboardQueryDto } from './dashboard-query.dto.js';

/** Days shown in the "received per day" chart, ending today. */
export const TREND_DAYS = 14;
/** Months shown in the "received and closed" chart, ending with this one. */
export const TREND_MONTHS = 6;

export interface DashboardSummary {
  totals: {
    all: number;
    open: number;
    receivedToday: number;
    receivedLast7Days: number;
    anonymous: number;
    /** Open cases past their target date. */
    overdue: number;
    /** Cases no longer open: resolved, referred, closed, rejected or duplicates. */
    closed: number;
    /** Open cases escalated automatically for being overdue. */
    escalated: number;
    /** Cases whose complainant appealed the outcome, waiting for an answer. */
    appealed: number;
    /** Open cases due within the next 7 days, not overdue yet. */
    dueSoon: number;
  };
  /**
   * Finished cases that had a target date: finished by it (met) or after it (missed).
   * compliance is the percentage met, or null when there are none yet.
   */
  sla: { met: number; missed: number; compliance: number | null };
  /** Received and finished per month (Addis Ababa calendar, "YYYY-MM"), oldest first. */
  perMonth: { month: string; received: number; closed: number }[];
  /** Open cases by priority; null for those not registered yet. */
  byPriority: { priority: Priority | null; count: number }[];
  byStatus: { status: ComplaintStatus; count: number }[];
  byChannel: { channel: ComplaintChannel; count: number }[];
  /** Complaints and whistleblower tips. */
  byKind: { kind: ReportKind; count: number }[];
  /**
   * Complaint categories. A report can name several, so these add up to more than the total.
   * Reports described only under "Other" have a null categoryId.
   */
  byTipType: { categoryId: string | null; name: LocalizedName | null; count: number }[];
  /** Reports that name where it happened; a tip may not. */
  byWorkUnit: { workUnitId: string; name: LocalizedName; count: number }[];
  /** One entry per day (Addis Ababa calendar), oldest first. */
  receivedPerDay: { date: string; count: number }[];
  /** Complainants' ratings of resolved cases (US-045): 1 Very dissatisfied ... 5 Very satisfied. */
  satisfaction: {
    average: number | null;
    count: number;
    byRating: { rating: number; count: number }[];
  };
  generatedAt: string;
}

/** Management and operational overview (FR-017). Team leads and administrators see all complaints. */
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
    const months = lastMonths(today, TREND_MONTHS);
    const monthsStart = addisDayStart(`${months[0]}-01`);

    const [
      all,
      open,
      receivedToday,
      receivedLast7Days,
      anonymous,
      overdue,
      escalated,
      appealed,
      dueSoon,
    ] = await Promise.all([
      this.prisma.complaint.count({ where: base }),
      this.prisma.complaint.count({ where: and({ status: { notIn: FINISHED_STATUSES } }) }),
      this.prisma.complaint.count({ where: and({ receivedAt: { gte: todayStart } }) }),
      this.prisma.complaint.count({ where: and({ receivedAt: { gte: weekStart } }) }),
      this.prisma.complaint.count({ where: and({ isAnonymous: true }) }),
      this.prisma.complaint.count({ where: and(overdueWhere(now)) }),
      this.prisma.complaint.count({
        where: and({ status: { notIn: FINISHED_STATUSES }, escalatedAt: { not: null } }),
      }),
      this.prisma.complaint.count({ where: and(pendingAppealWhere) }),
      this.prisma.complaint.count({ where: and(dueSoonWhere(now)) }),
    ]);

    // Finished cases' times, for the SLA figure and the monthly chart. Only three dates per case.
    const finishedTimes = { resolvedAt: true, closedAt: true, statusChangedAt: true } as const;
    const [timed, recentlyReceived, recentlyFinished] = await Promise.all([
      this.prisma.complaint.findMany({
        where: and({ status: { in: FINISHED_STATUSES }, dueAt: { not: null } }),
        select: { dueAt: true, ...finishedTimes },
      }),
      this.prisma.complaint.findMany({
        where: and({ receivedAt: { gte: monthsStart } }),
        select: { receivedAt: true },
      }),
      this.prisma.complaint.findMany({
        where: and({
          status: { in: FINISHED_STATUSES },
          OR: [
            { resolvedAt: { gte: monthsStart } },
            { closedAt: { gte: monthsStart } },
            { statusChangedAt: { gte: monthsStart } },
          ],
        }),
        select: finishedTimes,
      }),
    ]);
    const met = timed.filter((row) => row.dueAt && finishedAt(row) <= row.dueAt).length;
    const missed = timed.length - met;
    const receivedByMonth = countBy(
      recentlyReceived.map((row) => addisDate(row.receivedAt).slice(0, 7)),
    );
    const closedByMonth = countBy(
      recentlyFinished
        .map((row) => finishedAt(row))
        .filter((at) => at >= monthsStart)
        .map((at) => addisDate(at).slice(0, 7)),
    );
    const byPriority = await this.prisma.complaint.groupBy({
      by: ['priority'],
      where: and({ status: { notIn: FINISHED_STATUSES } }),
      _count: { _all: true },
    });
    const PRIORITY_ORDER: (Priority | null)[] = ['CRITICAL', 'HIGH', 'MEDIUM', 'LOW', null];

    const [byStatus, byChannel, byKind, unitRows, byType, otherOnly, perDay] = await Promise.all([
      this.prisma.complaint.groupBy({ by: ['status'], where: base, _count: { _all: true } }),
      this.prisma.complaint.groupBy({ by: ['channel'], where: base, _count: { _all: true } }),
      this.prisma.complaint.groupBy({ by: ['kind'], where: base, _count: { _all: true } }),
      this.prisma.complaint.groupBy({ by: ['workUnitId'], where: base, _count: { _all: true } }),
      this.prisma.complaintTipType.groupBy({
        by: ['categoryId'],
        where: { complaint: base },
        _count: { _all: true },
      }),
      this.prisma.complaint.count({
        where: and({ tipTypes: { none: {} }, otherTipType: { not: null } }),
      }),
      // Few enough rows for a fortnight that counting them here is simpler than filtered SQL.
      this.prisma.complaint.findMany({
        where: and({ receivedAt: { gte: trendStart } }),
        select: { receivedAt: true },
      }),
    ]);

    const byUnit = unitRows.flatMap((row) =>
      row.workUnitId ? [{ workUnitId: row.workUnitId, count: row._count._all }] : [],
    );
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

    const ratings = await this.prisma.complaintFeedback.groupBy({
      by: ['rating'],
      where: { complaint: base },
      _count: { _all: true },
    });
    const rated = ratings.reduce((sum, row) => sum + row._count._all, 0);
    const ratingSum = ratings.reduce((sum, row) => sum + row.rating * row._count._all, 0);

    const byCount = (a: { count: number }, b: { count: number }) => b.count - a.count;
    return {
      satisfaction: {
        average: rated > 0 ? Math.round((ratingSum / rated) * 10) / 10 : null,
        count: rated,
        byRating: [1, 2, 3, 4, 5].map((rating) => ({
          rating,
          count: ratings.find((row) => row.rating === rating)?._count._all ?? 0,
        })),
      },
      totals: {
        all,
        open,
        receivedToday,
        receivedLast7Days,
        anonymous,
        overdue,
        closed: all - open,
        escalated,
        appealed,
        dueSoon,
      },
      sla: {
        met,
        missed,
        compliance: timed.length > 0 ? Math.round((met / timed.length) * 100) : null,
      },
      perMonth: months.map((month) => ({
        month,
        received: receivedByMonth.get(month) ?? 0,
        closed: closedByMonth.get(month) ?? 0,
      })),
      byPriority: byPriority
        .map((row) => ({ priority: row.priority, count: row._count._all }))
        .sort((a, b) => PRIORITY_ORDER.indexOf(a.priority) - PRIORITY_ORDER.indexOf(b.priority)),
      byStatus: byStatus
        .map((row) => ({ status: row.status, count: row._count._all }))
        .sort(byCount),
      byChannel: byChannel
        .map((row) => ({ channel: row.channel, count: row._count._all }))
        .sort(byCount),
      byKind: byKind.map((row) => ({ kind: row.kind, count: row._count._all })).sort(byCount),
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
          count: row.count,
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
  if (filters.kind) where.kind = filters.kind;
  if (filters.tipTypeId) where.tipTypes = { some: { categoryId: filters.tipTypeId } };
  return where;
}

const countBy = (keys: string[]) => {
  const counts = new Map<string, number>();
  for (const key of keys) counts.set(key, (counts.get(key) ?? 0) + 1);
  return counts;
};

/** The last n months ("YYYY-MM") ending with the month of this Addis Ababa day, oldest first. */
function lastMonths(today: string, n: number): string[] {
  const [year, month] = today.split('-').map(Number);
  return Array.from({ length: n }, (_, i) => {
    const d = new Date(Date.UTC(year, month - 1 - (n - 1 - i), 1));
    return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`;
  });
}
