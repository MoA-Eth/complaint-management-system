import type { StaffPermission, StaffRole, StaffUser } from '@/api/auth';

/**
 * The case steps are fixed per role, as in the API (backend src/auth/permissions.ts). Everything
 * else comes from the signed-in user's permissions, which administrators set on the Roles &
 * permissions screen (US-047).
 */
export const CASE_READERS: StaffRole[] = [
  'ADMIN',
  'OFFICER',
  'INVESTIGATOR',
  'AUDITOR',
  'VIEWER',
  'LAWYER',
];
/** Make the final decision on every case (shown as "Senior manager"). */
export const EXECUTIVES: StaffRole[] = ['VIEWER'];
export const ADMIN_ROLES: StaffRole[] = ['ADMIN'];
/** Must belong to a work unit. */
export const UNIT_ROLES: StaffRole[] = ['INVESTIGATOR'];

export const can = (user: Pick<StaffUser, 'permissions'>, permission: StaffPermission) =>
  user.permissions.includes(permission);

/** Sees only the cases they lead or sit on the committee of (investigators, by default). */
export const ownCasesOnly = (user: Pick<StaffUser, 'permissions'>) => !can(user, 'READ_ALL_CASES');

/** Committee members who otherwise see every case get their own "My committee cases". */
export const hasCommitteeMenu = (user: Pick<StaffUser, 'permissions'>) =>
  can(user, 'JOIN_COMMITTEE') && !ownCasesOnly(user);

/** Where someone lands after signing in: the dashboard, or else their cases. */
export const homeFor = (user: Pick<StaffUser, 'permissions'>) =>
  can(user, 'VIEW_DASHBOARD') ? '/dashboard' : '/complaints';
