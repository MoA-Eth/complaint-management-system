import type { StaffPermission, StaffRole, StaffUser } from '@/api/auth';

/**
 * The case steps are fixed per role, as in the API (backend src/auth/permissions.ts). Everything
 * else comes from the signed-in user's permissions, which administrators set on the Roles &
 * permissions screen (US-047).
 */
export const CASE_READERS: StaffRole[] = [
  'ADMIN',
  'TEAM_LEAD',
  'CASE_OFFICER',
  'AUDITOR',
  'SENIOR_MANAGER',
  'LAWYER',
];
/** Make the final decision on every case (shown as "Senior manager"). */
export const SENIOR_MANAGERS: StaffRole[] = ['SENIOR_MANAGER'];
export const ADMIN_ROLES: StaffRole[] = ['ADMIN'];
/** Must belong to a work unit. */
export const UNIT_ROLES: StaffRole[] = ['CASE_OFFICER'];

export const can = (user: Pick<StaffUser, 'permissions'>, permission: StaffPermission) =>
  user.permissions.includes(permission);

/** Sees only the cases they lead or sit on the committee of (case officers, by default). */
export const ownCasesOnly = (user: Pick<StaffUser, 'permissions'>) => !can(user, 'READ_ALL_CASES');

/** Committee members who otherwise see every case get their own "My committee cases". */
export const hasCommitteeMenu = (user: Pick<StaffUser, 'permissions'>) =>
  can(user, 'JOIN_COMMITTEE') && !ownCasesOnly(user);

/** A phone-sized screen, where the case list is the start page until there is a mobile app. */
export const isPhone = () =>
  typeof window !== 'undefined' &&
  typeof window.matchMedia === 'function' &&
  window.matchMedia('(max-width: 767px)').matches;

/** Where staff land after signing in: the case list on a phone, otherwise the dashboard. */
export const landingPath = () => (isPhone() ? '/complaints' : '/dashboard');

/** The start page: the dashboard (not on a phone), or else their cases. */
export const homeFor = (user: Pick<StaffUser, 'permissions'>) =>
  can(user, 'VIEW_DASHBOARD') && !isPhone() ? '/dashboard' : '/complaints';
