import type { ComplaintStatus } from '../../generated/prisma/index.js';
import type { StaffPrincipal } from '../auth/auth.decorators.js';
import { CASE_MANAGERS } from '../auth/permissions.js';

/**
 * The case lifecycle (BRD section 10):
 *
 *   Submitted -> Registered -> Assigned -> Under investigation <-> Awaiting information
 *     -> Resolution proposed -> Resolved -> Closed
 *
 * with Rejected and Duplicate at review, sending a proposal back for more work, and reopening.
 */
export const CASE_ACTIONS = [
  'register',
  'reject',
  'mark_duplicate',
  'assign',
  'start',
  'await_info',
  'resume',
  'propose',
  'approve',
  'return',
  'close',
  'reopen',
] as const;
export type CaseAction = (typeof CASE_ACTIONS)[number];

/**
 * Who takes a step:
 * - manager: complaint officers and administrators, on any case;
 * - supervisor: a supervisor, on cases of their own work unit;
 * - assignee: the person the case is assigned to.
 */
type Party = 'manager' | 'supervisor' | 'assignee';

export interface ActionRule {
  from: ComplaintStatus[];
  to: ComplaintStatus;
  by: Party[];
  /** A reason or note must be given (it is kept as an internal note). */
  noteRequired: boolean;
}

const OPEN_FOR_ASSIGNMENT: ComplaintStatus[] = [
  'REGISTERED',
  'ASSIGNED',
  'UNDER_INVESTIGATION',
  'AWAITING_INFORMATION',
  'REOPENED',
];

export const ACTION_RULES: Record<CaseAction, ActionRule> = {
  register: { from: ['SUBMITTED'], to: 'REGISTERED', by: ['manager'], noteRequired: false },
  reject: {
    from: ['SUBMITTED', 'REGISTERED'],
    to: 'REJECTED',
    by: ['manager'],
    noteRequired: true,
  },
  mark_duplicate: {
    from: ['SUBMITTED', 'REGISTERED'],
    to: 'DUPLICATE',
    by: ['manager'],
    noteRequired: true,
  },
  // Assigning again (to someone else) is allowed until a resolution is proposed.
  assign: {
    from: OPEN_FOR_ASSIGNMENT,
    to: 'ASSIGNED',
    by: ['manager', 'supervisor'],
    noteRequired: false,
  },
  start: { from: ['ASSIGNED'], to: 'UNDER_INVESTIGATION', by: ['assignee'], noteRequired: false },
  await_info: {
    from: ['UNDER_INVESTIGATION'],
    to: 'AWAITING_INFORMATION',
    by: ['assignee'],
    noteRequired: true,
  },
  resume: {
    from: ['AWAITING_INFORMATION'],
    to: 'UNDER_INVESTIGATION',
    by: ['assignee'],
    noteRequired: false,
  },
  propose: {
    from: ['UNDER_INVESTIGATION'],
    to: 'RESOLUTION_PROPOSED',
    by: ['assignee'],
    noteRequired: false,
  },
  approve: {
    from: ['RESOLUTION_PROPOSED'],
    to: 'RESOLVED',
    by: ['manager', 'supervisor'],
    noteRequired: false,
  },
  return: {
    from: ['RESOLUTION_PROPOSED'],
    to: 'UNDER_INVESTIGATION',
    by: ['manager', 'supervisor'],
    noteRequired: true,
  },
  close: { from: ['RESOLVED'], to: 'CLOSED', by: ['manager'], noteRequired: false },
  reopen: {
    from: ['RESOLVED', 'CLOSED', 'REJECTED', 'DUPLICATE'],
    to: 'REOPENED',
    by: ['manager', 'supervisor'],
    noteRequired: true,
  },
};

export interface CaseState {
  status: ComplaintStatus;
  assigneeId: string | null;
  responsibleUnitId: string | null;
}

function parties(actor: StaffPrincipal, state: CaseState): Set<Party> {
  const result = new Set<Party>();
  if (CASE_MANAGERS.includes(actor.role)) result.add('manager');
  if (
    actor.role === 'SUPERVISOR' &&
    actor.workUnitId !== null &&
    state.responsibleUnitId === actor.workUnitId
  ) {
    result.add('supervisor');
  }
  if (state.assigneeId === actor.id) result.add('assignee');
  return result;
}

export function canTake(actor: StaffPrincipal, state: CaseState, action: CaseAction): boolean {
  const rule = ACTION_RULES[action];
  if (!rule.from.includes(state.status)) return false;
  // Nobody approves or sends back their own proposed resolution (separation of duties).
  if ((action === 'approve' || action === 'return') && state.assigneeId === actor.id) return false;
  const roles = parties(actor, state);
  return rule.by.some((party) => roles.has(party));
}

export function allowedActions(actor: StaffPrincipal, state: CaseState): CaseAction[] {
  return CASE_ACTIONS.filter((action) => canTake(actor, state, action));
}
