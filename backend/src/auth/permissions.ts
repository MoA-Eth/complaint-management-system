import type { StaffRole } from '../../generated/prisma/index.js';

/**
 * Who may use which part of the staff workspace. The API enforces these with @Roles; the web app
 * uses the same lists to build each role's menu.
 */
export const CASE_READERS: StaffRole[] = [
  'ADMIN',
  'OFFICER',
  'SUPERVISOR',
  'INVESTIGATOR',
  'AUDITOR',
];
/** Counts only, never personal data. */
export const DASHBOARD_ROLES: StaffRole[] = ['ADMIN', 'OFFICER', 'SUPERVISOR', 'AUDITOR', 'VIEWER'];
export const AUDIT_LOG_ROLES: StaffRole[] = ['ADMIN', 'AUDITOR'];
/** Register, reject, assign anywhere, close and reopen. */
export const CASE_MANAGERS: StaffRole[] = ['ADMIN', 'OFFICER'];
/** May add internal notes to the cases they can see. */
export const NOTE_WRITERS: StaffRole[] = ['ADMIN', 'OFFICER', 'SUPERVISOR', 'INVESTIGATOR'];
/** Can be given a case to investigate. */
export const ASSIGNABLE_ROLES: StaffRole[] = ['INVESTIGATOR', 'SUPERVISOR'];
/** Must belong to a work unit. */
export const UNIT_ROLES: StaffRole[] = ['INVESTIGATOR', 'SUPERVISOR'];
/** See the case but not who reported it. */
export const IDENTITY_HIDDEN_ROLES: StaffRole[] = ['AUDITOR'];
