import type { StaffPermission, StaffRole } from '../../generated/prisma/index.js';

/**
 * Who may use which part of the staff workspace.
 *
 * The case steps (who registers, assigns, proposes and decides) are fixed per role below. What
 * else a role may do (dashboard, reports, audit log, every case or only their own, the reporter's
 * identity, notes, committees) is a permission an administrator sets on the Roles & permissions
 * screen (US-047); see RolePermissionsService.
 */
export const CASE_READERS: StaffRole[] = [
  'ADMIN',
  'TEAM_LEAD',
  'CASE_OFFICER',
  'AUDITOR',
  'SENIOR_MANAGER',
  'LAWYER',
];
/** Register, reject, assign anywhere, close and reopen. */
export const CASE_MANAGERS: StaffRole[] = ['ADMIN', 'TEAM_LEAD'];
/** Make the final decision on every case (shown as "Senior manager"). */
export const SENIOR_MANAGERS: StaffRole[] = ['SENIOR_MANAGER'];
/** Must belong to a work unit. */
export const UNIT_ROLES: StaffRole[] = ['CASE_OFFICER'];

export const PERMISSIONS: StaffPermission[] = [
  'VIEW_DASHBOARD',
  'VIEW_REPORTS',
  'VIEW_AUDIT_LOG',
  'READ_ALL_CASES',
  'SEE_REPORTER_IDENTITY',
  'ADD_NOTES',
  'JOIN_COMMITTEE',
  'RECORD_PAPER_DECISION',
  'AWAITING_DECISION_MENU',
];

/** Roles whose permissions an administrator can change. */
export const CONFIGURABLE_ROLES: StaffRole[] = [
  'TEAM_LEAD',
  'CASE_OFFICER',
  'AUDITOR',
  'SENIOR_MANAGER',
  'LAWYER',
];

/**
 * Administrators always have these, so nobody can lock everyone out. Not the case-handling ones:
 * administrators are never on a committee, assigned a case or asked for the final decision.
 */
export const ADMIN_PERMISSIONS: StaffPermission[] = PERMISSIONS.filter(
  (p) => p !== 'JOIN_COMMITTEE' && p !== 'RECORD_PAPER_DECISION' && p !== 'AWAITING_DECISION_MENU',
);

/**
 * Permissions a role cannot lose because its case steps need them: team leads register and assign
 * every new case and senior managers decide them, so both must see every case.
 */
export const LOCKED_PERMISSIONS: Partial<Record<StaffRole, StaffPermission[]>> = {
  TEAM_LEAD: ['READ_ALL_CASES'],
  SENIOR_MANAGER: ['READ_ALL_CASES'],
};

export const can = (
  actor: { permissions: readonly StaffPermission[] },
  permission: StaffPermission,
) => actor.permissions.includes(permission);
