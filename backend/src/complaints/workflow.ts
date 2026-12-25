import type { ComplaintStatus } from '../../generated/prisma/index.js';
import type { StaffPrincipal } from '../auth/auth.decorators.js';
import { CASE_MANAGERS, SENIOR_MANAGERS } from '../auth/permissions.js';

/**
 * The case lifecycle (BRD section 10):
 *
 *   Submitted -> Registered -> Assigned -> Under investigation <-> Awaiting information
 *     -> Resolution proposed -> Awaiting decision -> Decision made -> Resolved (or Referred) -> Closed
 *
 * A team lead checks the assignee's proposal and sends it to the senior managers, who make the final
 * decision; the team lead then carries it out. Rejected and Duplicate happen at review; a proposal can
 * be sent back for more work, by the team lead or the senior managers; finished cases can be reopened.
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
  /** The assignee sends the finished investigation straight to the final decision. */
  'submit_for_decision',
  /** No longer offered: senior managers decide (see decide). Kept so older history still reads. */
  'approve',
  'return',
  'forward',
  'decide',
  'more_investigation',
  'resolve',
  'close',
  'reopen',
  /** An appeal is answered by keeping the outcome; reopen is the other answer. */
  'uphold_appeal',
] as const;
export type CaseAction = (typeof CASE_ACTIONS)[number];

/**
 * Who takes a step:
 * - manager: team leads and administrators, on any case;
 * - assignee: the person the case is assigned to;
 * - seniorManager: the senior managers, who make the final decision on every case.
 */
type Party = 'manager' | 'assignee' | 'seniorManager';

export interface ActionRule {
  from: ComplaintStatus[];
  to: ComplaintStatus;
  by: Party[];
  /** A reason or note must be given (it is kept as an internal note). */
  noteRequired: boolean;
  /** A further condition on the case beyond its status. */
  when?: (state: CaseState) => boolean;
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
  // Assigning again (to someone else) is allowed until a resolution is proposed. A new case can
  // be assigned straight away: it is classified on the way, with the priority given here.
  assign: {
    from: ['SUBMITTED', ...OPEN_FOR_ASSIGNMENT],
    to: 'ASSIGNED',
    by: ['manager'],
    noteRequired: false,
  },
  // A reopened case stays with its assignee, who can take it up again straight away;
  // the team lead can still reassign it.
  start: {
    from: ['ASSIGNED', 'REOPENED'],
    to: 'UNDER_INVESTIGATION',
    by: ['assignee'],
    noteRequired: false,
  },
  // The question for the complainant is required instead (see the service). The case stays
  // under investigation; the open question marks it as waiting for the complainant.
  await_info: {
    from: ['UNDER_INVESTIGATION'],
    to: 'UNDER_INVESTIGATION',
    by: ['assignee'],
    noteRequired: false,
    when: (state) => !state.infoRequest,
  },
  resume: {
    from: ['UNDER_INVESTIGATION', 'AWAITING_INFORMATION'],
    to: 'UNDER_INVESTIGATION',
    by: ['assignee'],
    noteRequired: false,
    when: (state) => Boolean(state.infoRequest),
  },
  // The proposal goes straight to the senior managers for their decision.
  propose: {
    from: ['UNDER_INVESTIGATION'],
    to: 'AWAITING_DECISION',
    by: ['assignee'],
    noteRequired: false,
  },
  submit_for_decision: {
    from: ['ASSIGNED', 'UNDER_INVESTIGATION', 'REOPENED'],
    to: 'AWAITING_DECISION',
    by: ['assignee'],
    noteRequired: false,
  },
  approve: { from: [], to: 'RESOLVED', by: ['manager'], noteRequired: false },
  return: {
    from: ['RESOLUTION_PROPOSED'],
    to: 'UNDER_INVESTIGATION',
    by: ['manager'],
    noteRequired: true,
  },
  forward: {
    from: ['RESOLUTION_PROPOSED'],
    to: 'AWAITING_DECISION',
    by: ['manager'],
    noteRequired: false,
  },
  decide: {
    from: ['AWAITING_DECISION'],
    to: 'DECISION_MADE',
    by: ['seniorManager'],
    noteRequired: false,
    when: (state) => !state.decidedAt,
  },
  more_investigation: {
    from: ['AWAITING_DECISION'],
    to: 'UNDER_INVESTIGATION',
    by: ['seniorManager'],
    noteRequired: true,
  },
  // Becomes Referred instead when the decision sends the case to another body.
  // Only once the senior managers have recorded their decision.
  resolve: {
    from: ['DECISION_MADE', 'AWAITING_DECISION'],
    to: 'CLOSED',
    by: ['manager'],
    noteRequired: false,
    when: (state) => Boolean(state.decidedAt),
  },
  close: { from: ['RESOLVED', 'REFERRED'], to: 'CLOSED', by: ['manager'], noteRequired: false },
  reopen: {
    from: ['RESOLVED', 'REFERRED', 'CLOSED', 'REJECTED', 'DUPLICATE', 'APPEALED'],
    to: 'REOPENED',
    by: ['manager'],
    noteRequired: true,
  },
  // The answer to the complainant is required instead (see the service).
  // An appeal keeps the outcome's status; it is open until it is answered.
  uphold_appeal: {
    from: ['REFERRED', 'CLOSED', 'REJECTED', 'APPEALED'],
    to: 'CLOSED',
    by: ['manager'],
    noteRequired: false,
    when: (state) => Boolean(state.appealedAt) && !state.appealResponse,
  },
};

export interface CaseState {
  status: ComplaintStatus;
  assigneeId: string | null;
  responsibleUnitId: string | null;
  /** The open question to the complainant, while waiting for the answer. */
  infoRequest?: string | null;
  decidedAt?: Date | null;
  appealedAt?: Date | null;
  appealResponse?: string | null;
}

function parties(actor: StaffPrincipal, state: CaseState): Set<Party> {
  const result = new Set<Party>();
  if (CASE_MANAGERS.includes(actor.role)) result.add('manager');
  if (state.assigneeId === actor.id) result.add('assignee');
  if (SENIOR_MANAGERS.includes(actor.role)) result.add('seniorManager');
  return result;
}

export function canTake(actor: StaffPrincipal, state: CaseState, action: CaseAction): boolean {
  const rule = ACTION_RULES[action];
  if (!rule.from.includes(state.status)) return false;
  if (rule.when && !rule.when(state)) return false;
  // Nobody passes on or sends back their own proposed resolution (separation of duties).
  if ((action === 'forward' || action === 'return') && state.assigneeId === actor.id) return false;
  const roles = parties(actor, state);
  return rule.by.some((party) => roles.has(party));
}

export function allowedActions(actor: StaffPrincipal, state: CaseState): CaseAction[] {
  return CASE_ACTIONS.filter((action) => canTake(actor, state, action));
}
