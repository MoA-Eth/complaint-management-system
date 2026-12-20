import { Injectable } from '@nestjs/common';
import type { ComplaintStatus, Prisma } from '../../generated/prisma/index.js';
import { addisDayStart, DAY_MS } from '../common/addis-time.js';
import { validationFailed } from '../common/validation.js';
import { FINISHED_STATUSES } from '../complaints/sla.js';
import { PrismaService } from '../prisma/prisma.service.js';

/** Longest period one report may cover. */
export const MAX_REPORT_DAYS = 3 * 366;

const RESOLVED: ComplaintStatus[] = ['RESOLVED', 'REFERRED', 'CLOSED'];

/**
 * Counts for complaints received in a period. Counts only: no names, phone numbers or free text,
 * so a report can be downloaded and shared.
 */
export interface ReportSummary {
  from: string;
  to: string;
  totals: {
    /** Received in the period. */
    received: number;
    /** Of those, not finished yet (as of now). */
    open: number;
    /** Of those, resolved or closed. */
    resolved: number;
    rejected: number;
    anonymous: number;
    /** Name at least one category marked sensitive. */
    sensitive: number;
  };
  /**
   * Average days from receipt to resolution, for the resolved ones. Uses the time of the last
   * status change, so a resolved complaint later edited counts to that change. Null if none.
   */
  averageDaysToClose: number | null;
  generatedAt: string;
}

@Injectable()
export class ReportsService {
  constructor(private readonly prisma: PrismaService) {}

  async summary(from: string, to: string, now = new Date()): Promise<ReportSummary> {
    const start = addisDayStart(from);
    const end = new Date(addisDayStart(to).getTime() + DAY_MS);
    const days = (end.getTime() - start.getTime()) / DAY_MS;
    if (days < 1) throw validationFailed({ to: ['Choose a last day on or after the first day.'] });
    if (days > MAX_REPORT_DAYS) {
      throw validationFailed({ to: ['A report can cover up to three years.'] });
    }

    const inPeriod: Prisma.ComplaintWhereInput = { receivedAt: { gte: start, lt: end } };
    const count = (where: Prisma.ComplaintWhereInput) =>
      this.prisma.complaint.count({ where: { ...inPeriod, ...where } });

    const [received, open, resolved, rejected, anonymous, sensitive, average] = await Promise.all([
      count({}),
      count({ status: { notIn: FINISHED_STATUSES } }),
      count({ status: { in: RESOLVED } }),
      count({ status: 'REJECTED' }),
      count({ isAnonymous: true }),
      count({
        tipTypes: {
          some: {
            category: { OR: [{ isSensitive: true }, { parent: { isSensitive: true } }] },
          },
        },
      }),
      this.prisma.$queryRaw<{ days: number | null }[]>`
        SELECT AVG(EXTRACT(EPOCH FROM ("status_changed_at" - "received_at")) / 86400)::float8 AS days
        FROM "complaint"
        WHERE "received_at" >= ${start} AND "received_at" < ${end}
          AND "status"::text IN ('RESOLVED', 'REFERRED', 'CLOSED')`,
    ]);

    const averageDays = average[0]?.days;
    return {
      from,
      to,
      totals: { received, open, resolved, rejected, anonymous, sensitive },
      averageDaysToClose: averageDays == null ? null : Math.round(averageDays * 10) / 10,
      generatedAt: now.toISOString(),
    };
  }

  /** The summary as CSV (UTF-8 with a byte-order mark, so Excel reads it correctly). */
  static toCsv(report: ReportSummary): string {
    const rows: [string, string | number][] = [
      ['Period from', report.from],
      ['Period to', report.to],
      ['Received', report.totals.received],
      ['Still open', report.totals.open],
      ['Resolved or closed', report.totals.resolved],
      ['Rejected', report.totals.rejected],
      ['Anonymous', report.totals.anonymous],
      ['Sensitive categories', report.totals.sensitive],
      ['Average days to close', report.averageDaysToClose ?? ''],
      ['Generated at (UTC)', report.generatedAt],
    ];
    const cell = (value: string | number) => {
      const text = String(value);
      return /[",\n]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text;
    };
    return (
      '﻿' +
      ['Measure,Value', ...rows.map(([k, v]) => `${cell(k)},${cell(v)}`)].join('\r\n') +
      '\r\n'
    );
  }
}
