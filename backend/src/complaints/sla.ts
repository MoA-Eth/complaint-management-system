import type { ComplaintStatus, Prisma } from '../../generated/prisma/index.js';

/** Statuses where the case is finished, so its target date no longer applies. */
export const FINISHED_STATUSES: ComplaintStatus[] = [
  'RESOLVED',
  'REFERRED',
  'CLOSED',
  'REJECTED',
  'DUPLICATE',
  'WITHDRAWN',
];

/** Past its target date, still open, and not paused waiting for information. */
export function isOverdue(
  complaint: { status: ComplaintStatus; dueAt: Date | null; slaPausedAt: Date | null },
  now: Date,
): boolean {
  return (
    complaint.dueAt !== null &&
    complaint.slaPausedAt === null &&
    complaint.dueAt < now &&
    !FINISHED_STATUSES.includes(complaint.status)
  );
}

/** The same test as a database filter. */
export const overdueWhere = (now: Date): Prisma.ComplaintWhereInput => ({
  dueAt: { lt: now },
  slaPausedAt: null,
  status: { notIn: FINISHED_STATUSES },
});

/** "Due soon" looks this far ahead. */
export const DUE_SOON_DAYS = 7;

/** Open, its clock running, and due within the next week: not overdue yet. */
export const dueSoonWhere = (now: Date): Prisma.ComplaintWhereInput => ({
  dueAt: { gte: now, lt: new Date(now.getTime() + DUE_SOON_DAYS * 86_400_000) },
  slaPausedAt: null,
  status: { notIn: FINISHED_STATUSES },
});

/** Addis Ababa keeps UTC+3 all year. */
const ADDIS_OFFSET_MS = 3 * 3_600_000;

/** Open, its clock running, and due before midnight in Addis Ababa: not overdue yet. */
export const dueTodayWhere = (now: Date): Prisma.ComplaintWhereInput => {
  const local = new Date(now.getTime() + ADDIS_OFFSET_MS);
  const midnight =
    Date.UTC(local.getUTCFullYear(), local.getUTCMonth(), local.getUTCDate() + 1) - ADDIS_OFFSET_MS;
  return {
    dueAt: { gte: now, lt: new Date(midnight) },
    slaPausedAt: null,
    status: { notIn: FINISHED_STATUSES },
  };
};

/** When a finished case finished: resolved, closed, or otherwise its last status change. */
export const finishedAt = (complaint: {
  resolvedAt: Date | null;
  closedAt: Date | null;
  statusChangedAt: Date;
}): Date => complaint.resolvedAt ?? complaint.closedAt ?? complaint.statusChangedAt;
