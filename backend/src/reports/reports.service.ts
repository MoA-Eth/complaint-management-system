import { Injectable } from '@nestjs/common';
import type {
  ComplaintChannel,
  ComplaintStatus,
  Prisma,
  Priority,
  ReportKind,
} from '../../generated/prisma/index.js';
import type { StaffPrincipal } from '../auth/auth.decorators.js';
import type { LocalizedName } from '../categories/categories.service.js';
import { addisDate, addisDayStart, DAY_MS } from '../common/addis-time.js';
import { validationFailed } from '../common/validation.js';
import { FINISHED_STATUSES } from '../complaints/sla.js';
import { caseScope } from '../complaints/staff-complaints.service.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { toPdf, toXlsx, type ReportDocument } from './export-formats.js';
import { REPORT_FILTERS, type ReportPeriodDto } from './report-period.dto.js';

/** Most cases listed in one report, newest first; the counts always cover every case. */
export const MAX_REPORT_CASES = 2000;

/** Longest period one report may cover. */
export const MAX_REPORT_DAYS = 3 * 366;

const RESOLVED: ComplaintStatus[] = ['RESOLVED', 'REFERRED', 'CLOSED'];

const KIND_NAMES: Record<ReportKind, string> = {
  COMPLAINT: 'Earlier reports',
  TIP: 'Whistleblower tips',
};

const KIND_NAME: Record<ReportKind, string> = { COMPLAINT: 'Earlier report', TIP: 'Tip' };

const STATUS_NAMES: Record<ComplaintStatus, string> = {
  SUBMITTED: 'Received',
  REGISTERED: 'Classified',
  UNDER_REVIEW: 'Being reviewed',
  ASSIGNED: 'Assigned',
  UNDER_INVESTIGATION: 'Being investigated',
  AWAITING_INFORMATION: 'Awaiting information',
  RESOLUTION_PROPOSED: 'Being finalised',
  AWAITING_DECISION: 'Awaiting decision',
  DECISION_MADE: 'Decision made',
  RESOLVED: 'Resolved',
  CLOSED: 'Closed',
  ESCALATED: 'Escalated',
  REOPENED: 'Reopened',
  REJECTED: 'Not accepted',
  WITHDRAWN: 'Withdrawn',
  DUPLICATE: 'Duplicate',
  REFERRED: 'Referred',
  APPEALED: 'Under appeal',
};

const PRIORITY_NAMES: Record<Priority, string> = {
  CRITICAL: 'Critical',
  HIGH: 'High',
  MEDIUM: 'Medium',
  LOW: 'Low',
};

const CHANNEL_NAMES: Record<ComplaintChannel, string> = { WEB: 'Website', SMS: 'SMS' };

/** The columns of the case list, the same in every download format. */
const CASE_COLUMNS = [
  'Reference',
  'Received',
  'Kind',
  'Type',
  'Department',
  'Status',
  'Priority',
  'Assigned to',
  'Channel',
];

/** One case in the report: basic facts only, never names, phone numbers or descriptions. */
export interface ReportCase {
  id: string;
  referenceNumber: string;
  receivedAt: string;
  kind: ReportKind;
  /** The categories chosen; "other" when the reporter described their own. */
  types: LocalizedName[];
  otherType: boolean;
  department: LocalizedName | null;
  status: ComplaintStatus;
  priority: Priority | null;
  assignee: string | null;
  channel: ComplaintChannel;
}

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
 * Counts for complaints and tips received in a period, and the cases behind them. Basic facts
 * only: no names, phone numbers or free text, so a report can be downloaded and shared.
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
  /**
   * The cases behind the counts, newest first, up to MAX_REPORT_CASES, and only those the
   * person may open. casesTotal says how many of those there are in all.
   */
  cases: ReportCase[];
  casesTotal: number;
  generatedAt: string;
}

@Injectable()
export class ReportsService {
  constructor(private readonly prisma: PrismaService) {}

  async summary(
    query: ReportPeriodDto,
    actor: StaffPrincipal,
    now = new Date(),
  ): Promise<ReportSummary> {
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
      cases,
      casesTotal,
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
      this.prisma.complaint.findMany({
        where: { AND: [inPeriod, caseScope(actor)] },
        orderBy: [{ receivedAt: 'desc' }, { referenceNumber: 'desc' }],
        take: MAX_REPORT_CASES,
        select: {
          id: true,
          referenceNumber: true,
          receivedAt: true,
          kind: true,
          otherTipType: true,
          status: true,
          priority: true,
          channel: true,
          tipTypes: { select: { category: { select: { nameEn: true, nameAm: true } } } },
          workUnit: { select: { nameEn: true, nameAm: true } },
          assignee: { select: { fullName: true } },
        },
      }),
      this.prisma.complaint.count({ where: { AND: [inPeriod, caseScope(actor)] } }),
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
      cases: cases.map((row) => ({
        id: row.id,
        referenceNumber: row.referenceNumber,
        receivedAt: row.receivedAt.toISOString(),
        kind: row.kind,
        types: row.tipTypes.map(({ category }) => ({ en: category.nameEn, am: category.nameAm })),
        otherType: Boolean(row.otherTipType),
        department: row.workUnit ? { en: row.workUnit.nameEn, am: row.workUnit.nameAm } : null,
        status: row.status,
        priority: row.priority,
        assignee: row.assignee?.fullName ?? null,
        channel: row.channel,
      })),
      casesTotal,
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

  /**
   * The report as every download lays it out: a short heading (the period, only the filters
   * chosen, the totals in one line), then one row per case with basic columns.
   */
  static document(report: ReportSummary): ReportDocument {
    const { totals } = report;
    const chosen = report.filters.map((filter) => `${FILTER_NAMES[filter.key]}: ${filter.label}`);
    const heading = [
      `Period: ${report.from} to ${report.to}`,
      ...(chosen.length > 0 ? [`Filtered by ${chosen.join('; ')}`] : []),
      [
        `${totals.received} received`,
        `${totals.tips} tips`,
        `${totals.complaints} earlier reports`,
        `${totals.open} open`,
        `${totals.resolved} resolved or closed`,
        `${totals.rejected} rejected`,
      ].join(' · '),
      ...(report.averageDaysToClose === null
        ? []
        : [`Average days to close: ${report.averageDaysToClose}`]),
      ...(report.cases.length < report.casesTotal
        ? [`Listing the newest ${report.cases.length} of ${report.casesTotal} cases.`]
        : []),
      `Generated at ${report.generatedAt} (UTC)`,
    ];
    const rows = report.cases.map((item) => [
      item.referenceNumber,
      // The day in Addis Ababa, like the period.
      addisDate(new Date(item.receivedAt)),
      KIND_NAME[item.kind],
      [...item.types.map((type) => type.en), ...(item.otherType ? ['Other'] : [])].join(', '),
      item.department?.en ?? '',
      STATUS_NAMES[item.status],
      item.priority ? PRIORITY_NAMES[item.priority] : '',
      item.assignee ?? '',
      CHANNEL_NAMES[item.channel],
    ]);
    return { title: 'Tips and earlier reports', heading, columns: CASE_COLUMNS, rows };
  }

  static toXlsx(report: ReportSummary): Buffer {
    return toXlsx(ReportsService.document(report));
  }

  static toPdf(report: ReportSummary): Buffer {
    return toPdf(ReportsService.document(report));
  }

  /** The case list as CSV (UTF-8 with a byte-order mark, so Excel reads it correctly). */
  static toCsv(report: ReportSummary): string {
    const { columns, rows } = ReportsService.document(report);
    const cell = (value: string | number) => {
      const text = String(value);
      return /[",\n]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text;
    };
    const line = (values: (string | number)[]) => values.map(cell).join(',');
    return '\uFEFF' + [line(columns), ...rows.map(line)].join('\r\n') + '\r\n';
  }
}
