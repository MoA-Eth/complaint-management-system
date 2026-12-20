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
