import { Injectable } from '@nestjs/common';
import type { ComplaintChannel, ComplaintStatus } from '../../generated/prisma/index.js';
import type { LocalizedName } from '../categories/categories.service.js';
import { addisDate, addisDayStart, DAY_MS } from '../common/addis-time.js';
import { PrismaService } from '../prisma/prisma.service.js';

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
  /** Top-level categories; subcategories count towards their parent. */
  byCategory: { categoryId: string; name: LocalizedName; count: number }[];
  byRegion: { region: string; count: number }[];
  /** One entry per day (Addis Ababa calendar), oldest first. */
  receivedPerDay: { date: string; count: number }[];
  generatedAt: string;
}

/** Management and operational overview (FR-017). Officers and administrators see all complaints. */
@Injectable()
export class DashboardService {
  constructor(private readonly prisma: PrismaService) {}

  async summary(now = new Date()): Promise<DashboardSummary> {
    const today = addisDate(now);
    const todayStart = addisDayStart(today);
    const weekStart = new Date(todayStart.getTime() - 6 * DAY_MS);
    const trendStart = new Date(todayStart.getTime() - (TREND_DAYS - 1) * DAY_MS);

    const [all, open, receivedToday, receivedLast7Days, anonymous] = await Promise.all([
      this.prisma.complaint.count(),
      this.prisma.complaint.count({ where: { status: { notIn: FINISHED_STATUSES } } }),
      this.prisma.complaint.count({ where: { receivedAt: { gte: todayStart } } }),
      this.prisma.complaint.count({ where: { receivedAt: { gte: weekStart } } }),
      this.prisma.complaint.count({ where: { isAnonymous: true } }),
    ]);

    const [byStatus, byChannel, byRegion, byRoot, perDay] = await Promise.all([
      this.prisma.complaint.groupBy({ by: ['status'], _count: { _all: true } }),
      this.prisma.complaint.groupBy({ by: ['channel'], _count: { _all: true } }),
      this.prisma.complaint.groupBy({ by: ['region'], _count: { _all: true } }),
      this.prisma.$queryRaw<{ root_id: string; count: bigint }[]>`
        SELECT COALESCE(c."parent_id", c."id") AS root_id, COUNT(*) AS count
        FROM "complaint" p JOIN "category" c ON c."id" = p."category_id"
        GROUP BY root_id`,
      this.prisma.$queryRaw<{ day: string; count: bigint }[]>`
        SELECT to_char(("received_at" AT TIME ZONE 'Africa/Addis_Ababa')::date, 'YYYY-MM-DD') AS day,
               COUNT(*) AS count
        FROM "complaint"
        WHERE "received_at" >= ${trendStart}
        GROUP BY day`,
    ]);

    const roots = await this.prisma.category.findMany({
      where: { id: { in: byRoot.map((row) => row.root_id) } },
      select: { id: true, nameEn: true, nameAm: true },
    });
    const rootById = new Map(roots.map((root) => [root.id, root]));
    const countByDay = new Map(perDay.map((row) => [row.day, Number(row.count)]));

    const byCount = (a: { count: number }, b: { count: number }) => b.count - a.count;
    return {
      totals: { all, open, receivedToday, receivedLast7Days, anonymous },
      byStatus: byStatus
        .map((row) => ({ status: row.status, count: row._count._all }))
        .sort(byCount),
      byChannel: byChannel
        .map((row) => ({ channel: row.channel, count: row._count._all }))
        .sort(byCount),
      byCategory: byRoot
        .map((row) => {
          const root = rootById.get(row.root_id);
          return {
            categoryId: row.root_id,
            name: { en: root?.nameEn ?? '', am: root?.nameAm ?? null },
            count: Number(row.count),
          };
        })
        .sort(byCount),
      byRegion: byRegion
        .map((row) => ({ region: row.region, count: row._count._all }))
        .sort(byCount),
      receivedPerDay: Array.from({ length: TREND_DAYS }, (_, i) => {
        const date = addisDate(new Date(trendStart.getTime() + i * DAY_MS));
        return { date, count: countByDay.get(date) ?? 0 };
      }),
      generatedAt: now.toISOString(),
    };
  }
}
