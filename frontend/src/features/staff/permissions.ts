import type { StaffRole } from '@/api/auth';

/** The same role lists the API enforces (backend src/auth/permissions.ts). */
export const CASE_READERS: StaffRole[] = ['ADMIN', 'OFFICER', 'INVESTIGATOR', 'AUDITOR', 'VIEWER'];
/** Make the final decision on every case (shown as "Executive"). */
export const EXECUTIVES: StaffRole[] = ['VIEWER'];
export const DASHBOARD_ROLES: StaffRole[] = ['ADMIN', 'OFFICER', 'AUDITOR', 'VIEWER'];
export const AUDIT_LOG_ROLES: StaffRole[] = ['ADMIN', 'AUDITOR'];
export const ADMIN_ROLES: StaffRole[] = ['ADMIN'];
/** Must belong to a work unit. */
export const UNIT_ROLES: StaffRole[] = ['INVESTIGATOR'];

/** Where a role lands after signing in: investigators straight to their cases. */
export const homeFor = (role: StaffRole) =>
  DASHBOARD_ROLES.includes(role) ? '/app' : '/app/complaints';
