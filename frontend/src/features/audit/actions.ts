import type { TFunction } from 'i18next';
import { isOneOf } from '@/lib/guards';

/** Every action the API writes to the audit log, with a readable label in en.json. */
export const AUDIT_ACTIONS = [
  'complaint.submitted',
  'complaint.viewed',
  'complaint.tracking_locked',
  'auth.login_succeeded',
  'auth.login_failed',
  'auth.account_locked',
  'auth.logout',
  'auth.password_changed',
  'user.created',
  'user.updated',
  'user.password_reset',
  'category.created',
  'category.updated',
] as const;

/** Filter groups for the audit log screen; a value ending in "." matches the whole group. */
export const AUDIT_GROUPS = [
  { value: 'complaint.', key: 'complaint' },
  { value: 'auth.', key: 'auth' },
  { value: 'user.', key: 'user' },
  { value: 'category.', key: 'category' },
] as const;

export function actionLabel(t: TFunction, action: string): string {
  return isOneOf(AUDIT_ACTIONS, action) ? t(`auditActions.${action}`) : action;
}
