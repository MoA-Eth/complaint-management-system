import type { TFunction } from 'i18next';
import { isOneOf } from '@/lib/guards';

/** Every action the API writes to the audit log, with a readable label in en.json. */
export const AUDIT_ACTIONS = [
  'complaint.submitted',
  'complaint.viewed',
  'complaint.attachment_downloaded',
  'complaint.attachment_added',
  'complaint.priority_changed',
  'complaint.reply_received',
  'complaint.due_soon',
  'complaint.escalated',
  'complaint.tracking_locked',
  'complaint.tracking_code_reissued',
  'complaint.assigned',
  'complaint.status_changed',
  'complaint.note_added',
  'complaint.recommendation_updated',
  'complaint.opinion_given',
  'complaint.decision_response_recorded',
  'complaint.feedback_given',
  'complaint.appealed',
  'auth.login_succeeded',
  'auth.login_failed',
  'auth.account_locked',
  'auth.logout',
  'auth.password_changed',
  'auth.password_reset_requested',
  'user.created',
  'user.updated',
  'user.password_reset',
  'category.created',
  'category.updated',
  'work_unit.created',
  'work_unit.updated',
  'report.downloaded',
  'permissions.updated',
  'service_levels.updated',
  'holiday.added',
  'holiday.removed',
] as const;

/** Filter groups for the audit log screen; a value ending in "." matches the whole group. */
export const AUDIT_GROUPS = [
  { value: 'complaint.', key: 'complaint' },
  { value: 'auth.', key: 'auth' },
  { value: 'user.', key: 'user' },
  { value: 'category.', key: 'category' },
  { value: 'work_unit.', key: 'work_unit' },
  { value: 'report.', key: 'report' },
  { value: 'permissions.', key: 'permissions' },
  { value: 'service_levels.', key: 'service_levels' },
  { value: 'holiday.', key: 'holiday' },
] as const;

export function actionLabel(t: TFunction, action: string): string {
  return isOneOf(AUDIT_ACTIONS, action) ? t(`auditActions.${action}`) : action;
}
