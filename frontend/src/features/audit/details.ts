import type { TFunction } from 'i18next';
import { CASE_ACTIONS, type AuditItem } from '@/api/staff';
import { isOneOf, isRecord } from '@/lib/guards';
import { formatCalendarDate, formatDateTime, formatNumber } from '@/lib/format';
import { actionLabel } from './actions';

/** One line of an audit entry's details: what it is, and its value before and after. */
export interface DetailRow {
  key: string;
  label: string;
  before?: string;
  after?: string;
}

/** Internal record ids: they mean nothing to a reader and are left out. */
const HIDDEN = new Set(['attachmentId', 'replyId', 'noteId', 'feedbackId']);

/** Fields holding an id or code that the API names in `names`. */
const NAMED = new Set([
  'assigneeId',
  'memberIds',
  'responsibleUnitId',
  'workUnitId',
  'workUnit',
  'tipTypes',
]);

/** Fields holding a moment (ISO date and time) or a calendar day (YYYY-MM-DD). */
const MOMENTS = new Set(['dueAt', 'lockedUntil', 'at', 'givenAt']);
const DAYS = new Set(['from', 'to', 'date']);

/** Fields whose values are codes with a label elsewhere in the translations. */
const CODE_LABELS: Record<string, string> = {
  status: 'status',
  priority: 'priority',
  role: 'roles',
  outcome: 'decision',
  decisionActions: 'decision',
  opinion: 'committee.opinion',
  evidence: 'submit.evidenceOption',
  channel: 'channels',
  reason: 'auditReasons',
};

/** Role codes used before 2026-12-22, still in older audit entries (the log cannot be changed). */
const OLD_ROLE_CODES: Record<string, string> = {
  OFFICER: 'TEAM_LEAD',
  INVESTIGATOR: 'CASE_OFFICER',
  VIEWER: 'SENIOR_MANAGER',
};
const roleCode = (code: string) => OLD_ROLE_CODES[code] ?? code;

/** "memberIds" -> "Member ids", for a field without its own label. */
function humanize(key: string): string {
  const words = key.replace(/([a-z])([A-Z])/g, '$1 $2').replace(/_/g, ' ');
  return words.charAt(0).toUpperCase() + words.slice(1).toLowerCase();
}

function fieldLabel(t: TFunction, key: string): string {
  return t(`auditFields.${key}`, { defaultValue: humanize(key) });
}

/** One stored value in words. */
function formatValue(
  t: TFunction,
  language: string,
  key: string,
  value: unknown,
  names: Record<string, string>,
): string {
  if (value === null || value === undefined || value === '') return t('auditFields.none');
  if (Array.isArray(value)) {
    if (value.length === 0) return t('auditFields.none');
    if (key === 'attachments') return t('auditFields.fileCount', { count: value.length });
    return value.map((item) => formatValue(t, language, key, item, names)).join(', ');
  }
  if (typeof value === 'boolean') return value ? t('auditFields.yes') : t('auditFields.no');
  if (typeof value === 'number') {
    if (key === 'rating') return t('auditFields.ratingOf', { rating: value });
    return formatNumber(value, language);
  }
  if (isRecord(value)) {
    const entries = Object.entries(value);
    if (entries.length === 0) return t('auditFields.none');
    return entries
      .map(([k, v]) => `${fieldLabel(t, k)}: ${formatValue(t, language, k, v, names)}`)
      .join('; ');
  }
  const text = typeof value === 'string' ? value : JSON.stringify(value);
  if (NAMED.has(key)) return names[text] ?? text;
  if (MOMENTS.has(key) && !Number.isNaN(Date.parse(text))) return formatDateTime(text, language);
  if (DAYS.has(key) && /^\d{4}-\d{2}-\d{2}$/.test(text)) return formatCalendarDate(text, language);
  if (key === 'step' && isOneOf(CASE_ACTIONS, text)) return t(`caseActions.${text}.label`);
  if (key === 'format') return text.toUpperCase();
  const group = CODE_LABELS[key];
  if (key === 'role') return t(`roles.${roleCode(text)}`, { defaultValue: text });
  if (group) return t(`${group}.${text}`, { defaultValue: text });
  return text;
}

const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

/** A role's permissions as "Added: …; Removed: …", from the lists before and after. */
function permissionChange(t: TFunction, before: unknown, after: unknown): string {
  const list = (value: unknown) =>
    Array.isArray(value) ? value.filter((v): v is string => typeof v === 'string') : [];
  const was = list(before);
  const now = list(after);
  const name = (p: string) => t(`rolePermissions.permissions.${p}.title`, { defaultValue: p });
  const added = now.filter((p) => !was.includes(p)).map(name);
  const removed = was.filter((p) => !now.includes(p)).map(name);
  return [
    added.length ? t('auditFields.added', { list: added.join(', ') }) : null,
    removed.length ? t('auditFields.removed', { list: removed.join(', ') }) : null,
  ]
    .filter(Boolean)
    .join('; ');
}

/**
 * An audit entry's before / after in words: one row per field, showing only what changed when
 * both sides are there. Ids become names, codes become their labels, dates are formatted.
 */
export function describeDetails(t: TFunction, language: string, item: AuditItem): DetailRow[] {
  const before = isRecord(item.before) ? item.before : {};
  const after = isRecord(item.after) ? item.after : {};
  const keys = [...new Set([...Object.keys(before), ...Object.keys(after)])].filter(
    (key) => !HIDDEN.has(key),
  );
  const hasBefore = isRecord(item.before);
  const hasAfter = isRecord(item.after);

  if (item.action === 'permissions.updated') {
    return keys.map((role) => ({
      key: role,
      label: t(`roles.${roleCode(role)}`, { defaultValue: role }),
      after: permissionChange(t, before[role], after[role]),
    }));
  }

  const rows: DetailRow[] = [];
  for (const key of keys) {
    const inBefore = key in before;
    const inAfter = key in after;
    if (inBefore && inAfter && same(before[key], after[key])) continue;
    const label =
      item.action === 'service_levels.updated'
        ? t(`priority.${key}`, { defaultValue: key })
        : fieldLabel(t, key);
    const show = (value: unknown) =>
      item.action === 'service_levels.updated' && typeof value === 'number'
        ? t('priority.within', { count: value })
        : formatValue(t, language, key, value, item.names);
    rows.push({
      key,
      label,
      ...(hasBefore ? { before: inBefore ? show(before[key]) : t('auditFields.none') } : {}),
      ...(hasAfter ? { after: inAfter ? show(after[key]) : t('auditFields.none') } : {}),
    });
  }
  return rows;
}

/** The entry's name in the list: a case step reads as the step ("Registered"), not "status changed". */
export function entryLabel(t: TFunction, item: Pick<AuditItem, 'action' | 'after'>): string {
  const step = isRecord(item.after) ? item.after.step : undefined;
  if (
    item.action === 'complaint.status_changed' &&
    typeof step === 'string' &&
    isOneOf(CASE_ACTIONS, step)
  ) {
    return t(`caseActions.${step}.done`);
  }
  return actionLabel(t, item.action);
}

/** "Under review → Assigned" for an entry that moved a case, else nothing. */
export function statusChange(t: TFunction, item: Pick<AuditItem, 'before' | 'after'>) {
  const from = isRecord(item.before) ? item.before.status : undefined;
  const to = isRecord(item.after) ? item.after.status : undefined;
  if (typeof from !== 'string' || typeof to !== 'string' || from === to) return null;
  return `${t(`status.${from}`, { defaultValue: from })} → ${t(`status.${to}`, { defaultValue: to })}`;
}
