import type { StaffRole } from '@/api/auth';

/** The same role lists the API enforces (backend src/auth/permissions.ts). */
export const CASE_READERS: StaffRole[] = [
  'ADMIN',
  'OFFICER',
  'SUPERVISOR',
  'INVESTIGATOR',
  'AUDITOR',
];
export const DASHBOARD_ROLES: StaffRole[] = ['ADMIN', 'OFFICER', 'SUPERVISOR', 'AUDITOR', 'VIEWER'];
export const AUDIT_LOG_ROLES: StaffRole[] = ['ADMIN', 'AUDITOR'];
export const ADMIN_ROLES: StaffRole[] = ['ADMIN'];
/** Must belong to a work unit. */
export const UNIT_ROLES: StaffRole[] = ['INVESTIGATOR', 'SUPERVISOR'];

/** Where a role lands after signing in: investigators straight to their cases. */
export const homeFor = (role: StaffRole) =>
  DASHBOARD_ROLES.includes(role) ? '/app' : '/app/complaints';
