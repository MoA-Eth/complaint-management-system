import { useTranslation } from 'react-i18next';
import {
  PRIORITIES,
  useServiceLevels,
  type Priority,
  type StaffComplaintListItem,
} from '@/api/staff';
import { Tag } from '@/components/staff/controls';
import { RadioGroup } from '@/components/ui/RadioGroup';
import { formatDateTime, formatMediumDate } from '@/lib/format';

const TONES = {
  CRITICAL: 'danger',
  HIGH: 'warning',
  MEDIUM: 'info',
  LOW: 'neutral',
} as const satisfies Record<Priority, string>;

/** The priority; on hover it says how long it allows. */
export function PriorityTag({
  priority,
  plain = false,
}: {
  priority: Priority | null;
  /** No hover hint, e.g. inside a link. */
  plain?: boolean;
}) {
  const { t } = useTranslation();
  const days = useServiceLevels().data?.[priority ?? 'MEDIUM'];
  if (!priority) return null;
  return (
    <Tag
      tone={TONES[priority]}
      hint={plain || days === undefined ? undefined : t('priority.within', { count: days })}
    >
      {t(`priority.${priority}`)}
    </Tag>
  );
}

/** Sensitive categories (corruption, abuse...) start at High; everything else at Medium. */
export function suggestedPriority(complaint: StaffComplaintListItem): Priority {
  return complaint.tipTypes.some((type) => type.isSensitive) ? 'HIGH' : 'MEDIUM';
}

/** Statuses where the case is finished and its target date no longer applies. */
export const FINISHED = ['RESOLVED', 'REFERRED', 'CLOSED', 'REJECTED', 'DUPLICATE', 'WITHDRAWN'];

/** "21 Dec 2026", in Addis Ababa time, for tight table cells. */
/** The target date, and whether it has passed or the clock is stopped. */
export function DueDate({
  complaint,
  compact = false,
}: {
  complaint: Pick<StaffComplaintListItem, 'dueAt' | 'overdue' | 'slaPaused' | 'status'>;
  /** Date only, and a dash once the case is finished: for lists. */
  compact?: boolean;
}) {
  const { t, i18n } = useTranslation();
  if (!complaint.dueAt || (compact && FINISHED.includes(complaint.status))) {
    return <span className="text-ink-muted">{compact ? '—' : t('priority.notSet')}</span>;
  }
  return (
    <span className="inline-flex flex-wrap items-center gap-1">
      <span
        className={`${complaint.overdue ? 'text-error font-semibold' : ''} ${compact ? 'whitespace-nowrap' : ''}`}
      >
        {compact
          ? formatMediumDate(complaint.dueAt, i18n.language)
          : formatDateTime(complaint.dueAt, i18n.language)}
      </span>
      {complaint.overdue && <Tag tone="danger">{t('priority.overdue')}</Tag>}
      {complaint.slaPaused && <Tag>{t('priority.paused')}</Tag>}
    </span>
  );
}

/** Choose a priority; each option says how long it allows. */
export function PriorityField({
  id,
  value,
  onChange,
  error,
}: {
  id: string;
  value: Priority | null;
  onChange: (value: Priority) => void;
  error?: string;
}) {
  const { t } = useTranslation();
  const levels = useServiceLevels();
  return (
    <RadioGroup
      id={id}
      label={t('priority.label')}
      hint={t('priority.hint')}
      labelSize="normal"
      value={value}
      onChange={(next) => {
        const found = PRIORITIES.find((priority) => priority === next);
        if (found) onChange(found);
      }}
      error={error}
      options={PRIORITIES.map((priority) => ({
        value: priority,
        label: t(`priority.${priority}`),
        hint: levels.data ? t('priority.within', { count: levels.data[priority] }) : undefined,
      }))}
    />
  );
}
