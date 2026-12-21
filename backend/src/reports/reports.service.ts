import { Injectable } from '@nestjs/common';
import type { ComplaintStatus, Prisma, ReportKind } from '../../generated/prisma/index.js';
import { addisDayStart, DAY_MS } from '../common/addis-time.js';
import { validationFailed } from '../common/validation.js';
import { FINISHED_STATUSES } from '../complaints/sla.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { toPdf, toXlsx, type ReportDocument, type ReportRow } from './export-formats.js';
import { REPORT_FILTERS, type ReportPeriodDto } from './report-period.dto.js';

/** Longest period one report may cover. */
export const MAX_REPORT_DAYS = 3 * 366;

const RESOLVED: ComplaintStatus[] = ['RESOLVED', 'REFERRED', 'CLOSED'];

const KIND_NAMES: Record<ReportKind, string> = {
  COMPLAINT: 'Complaints',
  TIP: 'Whistleblower tips',
};

const FILTER_NAMES: Record<(typeof REPORT_FILTERS)[number], string> = {
  kind: 'Kind of report',
  tipTypeId: 'Category',
  workUnitId: 'Department',
  status: 'Status',
  priority: 'Priority',
  assigneeId: 'Assigned to',
  channel: 'Channel',
};

/**
 * Counts for complaints received in a period. Counts only: no names, phone numbers or free text,
 * so a report can be downloaded and shared.
 */
export interface ReportSummary {
  from: string;
  to: string;
  /** The filters applied, with readable names (empty when none). */
  filters: { key: (typeof REPORT_FILTERS)[number]; value: string; label: string }[];
  totals: {
    /** Received in the period. */
    received: number;
    /** Of those, complaints about a service and whistleblower tips. */
    complaints: number;
    tips: number;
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

  async summary(query: ReportPeriodDto, now = new Date()): Promise<ReportSummary> {
    const { from, to } = query;
    const start = addisDayStart(from);
    const end = new Date(addisDayStart(to).getTime() + DAY_MS);
    const days = (end.getTime() - start.getTime()) / DAY_MS;
    if (days < 1) throw validationFailed({ to: ['Choose a last day on or after the first day.'] });
    if (days > MAX_REPORT_DAYS) {
      throw validationFailed({ to: ['A report can cover up to three years.'] });
    }

    const inPeriod: Prisma.ComplaintWhereInput = { receivedAt: { gte: start, lt: end } };
    if (query.tipTypeId) inPeriod.tipTypes = { some: { categoryId: query.tipTypeId } };
    if (query.workUnitId) inPeriod.workUnitId = query.workUnitId;
    if (query.status) inPeriod.status = query.status;
    if (query.priority) inPeriod.priority = query.priority;
    if (query.assigneeId) inPeriod.assigneeId = query.assigneeId;
    if (query.channel) inPeriod.channel = query.channel;
    if (query.kind) inPeriod.kind = query.kind;
    const count = (where: Prisma.ComplaintWhereInput) =>
      this.prisma.complaint.count({ where: { AND: [inPeriod, where] } });

    const [
      received,
      complaints,
      tips,
      open,
      resolved,
      rejected,
      anonymous,
      sensitive,
      closedCases,
    ] = await Promise.all([
      count({}),
      count({ kind: 'COMPLAINT' }),
      count({ kind: 'TIP' }),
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
      this.prisma.complaint.findMany({
        where: { AND: [inPeriod, { status: { in: RESOLVED } }] },
        select: { receivedAt: true, statusChangedAt: true },
      }),
    ]);

    const averageDays =
      closedCases.length === 0
        ? null
        : closedCases.reduce(
            (sum, row) => sum + (row.statusChangedAt.getTime() - row.receivedAt.getTime()),
            0,
          ) /
          closedCases.length /
          DAY_MS;
    return {
      from,
      to,
      filters: await this.filterLabels(query),
      totals: { received, complaints, tips, open, resolved, rejected, anonymous, sensitive },
      averageDaysToClose: averageDays == null ? null : Math.round(averageDays * 10) / 10,
      generatedAt: now.toISOString(),
    };
  }

  /** Readable names for the filters applied, for the page and the download. */
  private async filterLabels(query: ReportPeriodDto): Promise<ReportSummary['filters']> {
    const [category, unit, person] = await Promise.all([
      query.tipTypeId
        ? this.prisma.category.findUnique({ where: { id: query.tipTypeId } })
        : undefined,
      query.workUnitId
        ? this.prisma.workUnit.findUnique({ where: { id: query.workUnitId } })
        : undefined,
      query.assigneeId
        ? this.prisma.staffUser.findUnique({
            where: { id: query.assigneeId },
            select: { fullName: true },
          })
        : undefined,
    ]);
    const names: Record<(typeof REPORT_FILTERS)[number], string | undefined> = {
      kind: query.kind && KIND_NAMES[query.kind],
      tipTypeId: category?.nameEn,
      workUnitId: unit?.nameEn,
      status: query.status,
      priority: query.priority,
      assigneeId: person?.fullName,
      channel: query.channel,
    };
    return REPORT_FILTERS.flatMap((key) => {
      const value = query[key];
      return value ? [{ key, value, label: names[key] ?? value }] : [];
    });
  }

  /** The summary as measure and value rows, the same in every download format. */
  static document(report: ReportSummary): ReportDocument {
    const rows: ReportRow[] = [
      ['Period from', report.from],
      ['Period to', report.to],
      // Every filter, "All" where none was chosen, so the file always says what it covers.
      ...REPORT_FILTERS.map((key): [string, string] => [
        FILTER_NAMES[key],
        report.filters.find((filter) => filter.key === key)?.label ?? 'All',
      ]),
      ['Received', report.totals.received],
      ['Complaints', report.totals.complaints],
      ['Whistleblower tips', report.totals.tips],
      ['Still open', report.totals.open],
      ['Resolved or closed', report.totals.resolved],
      ['Rejected', report.totals.rejected],
      ['Anonymous', report.totals.anonymous],
      ['Sensitive categories', report.totals.sensitive],
      ['Average days to close', report.averageDaysToClose ?? ''],
      ['Generated at (UTC)', report.generatedAt],
    ];
    return { title: 'Complaints summary', rows };
  }

  static toXlsx(report: ReportSummary): Buffer {
    return toXlsx(ReportsService.document(report));
  }

  static toPdf(report: ReportSummary): Buffer {
    return toPdf(ReportsService.document(report));
  }

  /** The summary as CSV (UTF-8 with a byte-order mark, so Excel reads it correctly). */
  static toCsv(report: ReportSummary): string {
    const { rows } = ReportsService.document(report);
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
