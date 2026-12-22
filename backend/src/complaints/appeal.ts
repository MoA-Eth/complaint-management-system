import type { ComplaintStatus, Prisma } from '../../generated/prisma/index.js';

/** How long after the outcome the complainant can appeal it. */
export const APPEAL_WINDOW_DAYS = 30;

/** Outcomes a complainant can appeal: decided, referred, closed or rejected. */
export const APPEALABLE_STATUSES: ComplaintStatus[] = ['REFERRED', 'CLOSED', 'REJECTED'];

/** Appeals not yet answered: the case keeps the status of the outcome being appealed. */
export const pendingAppealWhere: Prisma.ComplaintWhereInput = {
  appealedAt: { not: null },
  appealResponse: null,
  status: { in: [...APPEALABLE_STATUSES, 'APPEALED'] },
};

interface AppealState {
  status: ComplaintStatus;
  resolvedAt: Date | null;
  statusChangedAt: Date;
  appealedAt: Date | null;
}

/** The last moment an appeal is accepted, or null when this case cannot be appealed. */
export function appealDeadline(complaint: AppealState): Date | null {
  if (!APPEALABLE_STATUSES.includes(complaint.status) || complaint.appealedAt) return null;
  // Counted from the outcome: when it was resolved, or (rejected) when it was turned down.
  const from = complaint.resolvedAt ?? complaint.statusChangedAt;
  return new Date(from.getTime() + APPEAL_WINDOW_DAYS * 24 * 60 * 60 * 1000);
}

export function canAppeal(complaint: AppealState, now = new Date()): boolean {
  const deadline = appealDeadline(complaint);
  return deadline !== null && now <= deadline;
}
