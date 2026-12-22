import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { StaffComplaintDetail } from '@/api/staff';
import { Tag } from '@/components/staff/controls';
import { formatDateTime } from '@/lib/format';
import { FINISHED, PriorityTag } from './Priority';

const DAY_MS = 24 * 60 * 60 * 1000;

/**
 * The case's target date at a glance: the date, whether it is on track, overdue, stopped or met,
 * and a bar for how much of the time from receipt to the target date has gone. The bar counts
 * calendar time; the target date itself is set in working days by the server.
 */
export function SlaCard({ complaint }: { complaint: StaffComplaintDetail }) {
  const { t, i18n } = useTranslation();
  // Read once when the page opens; the card refreshes with the case.
  const [now] = useState(Date.now);
  const finished = FINISHED.includes(complaint.status);
  const due = complaint.dueAt ? new Date(complaint.dueAt).getTime() : null;
  const finishedAt = complaint.resolution.resolvedAt ?? complaint.resolution.closedAt;
  const end = finished ? new Date(finishedAt ?? complaint.statusChangedAt).getTime() : now;
  const start = new Date(complaint.receivedAt).getTime();
  const used = due && due > start ? Math.min(1, Math.max(0, (end - start) / (due - start))) : 0;
  const daysLeft = due ? Math.ceil((due - end) / DAY_MS) : 0;

  let state: { tone: 'success' | 'danger' | 'neutral' | 'info'; label: string } | null = null;
  if (due) {
    if (finished) {
      state =
        end <= due
          ? { tone: 'success', label: t('sla.met') }
          : { tone: 'danger', label: t('sla.missed') };
    } else if (complaint.slaPaused) state = { tone: 'neutral', label: t('priority.paused') };
    else if (complaint.overdue) state = { tone: 'danger', label: t('priority.overdue') };
    else state = { tone: 'success', label: t('sla.onTrack') };
  }

  return (
    <section
      aria-labelledby="case-sla"
      className="bg-surface border-line-soft rounded-[var(--radius-card)] border p-4"
    >
      <div className="mb-2 flex items-center justify-between gap-2">
        <h2 id="case-sla" className="text-lg font-bold">
          {t('priority.due')}
        </h2>
        {state && <Tag tone={state.tone}>{state.label}</Tag>}
      </div>
      {complaint.dueAt ? (
        <>
          <p className="text-xl font-bold">{formatDateTime(complaint.dueAt, i18n.language)}</p>
          <div aria-hidden className="bg-surface-muted mt-3 h-2 overflow-hidden rounded-full">
            <div
              className={`h-full rounded-full ${complaint.overdue ? 'bg-error' : 'bg-brand'}`}
              style={{ width: `${Math.round(used * 100)}%` }}
            />
          </div>
          {!finished && !complaint.slaPaused && (
            <p
              className={`mt-2 text-sm ${daysLeft < 0 ? 'text-error font-semibold' : 'text-ink-muted'}`}
            >
              {daysLeft < 0
                ? t('sla.overdueBy', { count: -daysLeft })
                : t('sla.daysLeft', { count: daysLeft })}
            </p>
          )}
        </>
      ) : (
        <p className="text-ink-muted">{t('sla.notSet')}</p>
      )}
      <dl className="border-line-soft mt-4 space-y-2 border-t pt-3">
        <div>
          <dt className="text-ink-muted text-sm">{t('priority.label')}</dt>
          <dd>
            {complaint.priority ? (
              <PriorityTag priority={complaint.priority} />
            ) : (
              <span className="text-ink-muted">{t('priority.notSet')}</span>
            )}
          </dd>
        </div>
        <div>
          <dt className="text-ink-muted text-sm">{t('complaints.received')}</dt>
          <dd>{formatDateTime(complaint.receivedAt, i18n.language)}</dd>
        </div>
      </dl>
    </section>
  );
}
