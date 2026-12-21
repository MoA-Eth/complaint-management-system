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
  'OFFICER',
  'INVESTIGATOR',
  'AUDITOR',
  'VIEWER',
  'LAWYER',
];
/** Register, reject, assign anywhere, close and reopen. */
export const CASE_MANAGERS: StaffRole[] = ['ADMIN', 'OFFICER'];
/** Make the final decision on every case (shown as "Senior manager"). */
export const EXECUTIVES: StaffRole[] = ['VIEWER'];
/** Must belong to a work unit. */
export const UNIT_ROLES: StaffRole[] = ['INVESTIGATOR'];

export const PERMISSIONS: StaffPermission[] = [
  'VIEW_DASHBOARD',
  'VIEW_REPORTS',
  'VIEW_AUDIT_LOG',
  'READ_ALL_CASES',
  'SEE_REPORTER_IDENTITY',
  'ADD_NOTES',
  'JOIN_COMMITTEE',
];

/** Roles whose permissions an administrator can change. */
export const CONFIGURABLE_ROLES: StaffRole[] = [
  'OFFICER',
  'INVESTIGATOR',
  'AUDITOR',
  'VIEWER',
  'LAWYER',
];

/** Administrators always have these, so nobody can lock everyone out. */
export const ADMIN_PERMISSIONS: StaffPermission[] = PERMISSIONS.filter(
  (p) => p !== 'JOIN_COMMITTEE',
);

/**
 * Permissions a role cannot lose because its case steps need them: officers register and assign
 * every new case and executives decide them, so both must see every case.
 */
export const LOCKED_PERMISSIONS: Partial<Record<StaffRole, StaffPermission[]>> = {
  OFFICER: ['READ_ALL_CASES'],
  VIEWER: ['READ_ALL_CASES'],
};

export const can = (
  actor: { permissions: readonly StaffPermission[] },
  permission: StaffPermission,
) => actor.permissions.includes(permission);
