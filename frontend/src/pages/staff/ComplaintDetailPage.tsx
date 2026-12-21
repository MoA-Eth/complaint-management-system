import type { TFunction } from 'i18next';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useParams } from 'react-router';
import { api } from '@/api/client';
import {
  attachmentUrl,
  CASE_ACTIONS,
  useStaffComplaint,
  type HistoryEntry,
  type StaffComplaintDetail,
} from '@/api/staff';
import { Icon } from '@/components/staff/Icon';
import { QueryError } from '@/components/staff/QueryError';
import { toast } from '@/components/staff/Toasts';
import { errorMessage } from '@/lib/errors';
import { SmallButton, Tag } from '@/components/staff/controls';
import { StatusTag } from '@/components/ui/StatusTag';
import { SummaryList } from '@/components/ui/SummaryList';
import { actionLabel } from '@/features/audit/actions';
import { AddFiles } from '@/features/cases/AddFiles';
import { KindTag } from '@/features/cases/KindTag';
import { NewTrackingCode } from '@/features/cases/NewTrackingCode';
import {
  CaseHandling,
  CaseNotes,
  CaseFeedback,
  CaseReplies,
  CommitteeOpinionForm,
  CaseResolution,
} from '@/features/cases/CaseHandling';
import { isOneOf, isRecord } from '@/lib/guards';
import { formatFileSize } from '@/components/ui/FileUpload';
import { formatCalendarDate, formatDateTime, formatNumber, localized } from '@/lib/format';

/** A status change reads as its step ("Registered", "Resolution approved"), not just "status changed". */
function historyLabel(t: TFunction, entry: HistoryEntry): string {
  const step = isRecord(entry.after) ? entry.after.step : undefined;
  if (
    entry.action === 'complaint.status_changed' &&
    typeof step === 'string' &&
    isOneOf(CASE_ACTIONS, step)
  ) {
    return t(`caseActions.${step}.done`);
  }
  return actionLabel(t, entry.action);
}

/** How many of the latest steps show before "Show all". */
const HISTORY_SHOWN = 6;

function HistoryList({ entries }: { entries: HistoryEntry[] }) {
  const { t, i18n } = useTranslation();
  const [all, setAll] = useState(false);
  const hidden = all ? 0 : Math.max(0, entries.length - HISTORY_SHOWN);
  return (
    <>
      {hidden > 0 && (
        <SmallButton className="mb-4" onPress={() => setAll(true)}>
          {t('caseView.showAllHistory', { count: entries.length })}
        </SmallButton>
      )}
      <ol className="border-rule border-l-2 pl-5">
        {entries.slice(hidden).map((entry) => (
          <li key={entry.id} className="relative pb-5 last:pb-0">
            <span
              aria-hidden
              className="bg-ink absolute top-2 -left-[27px] size-3 rounded-full ring-2 ring-white"
            />
            <p className="font-semibold">{historyLabel(t, entry)}</p>
            <p className="text-ink-muted text-sm">
              {formatDateTime(entry.occurredAt, i18n.language)}
              {' · '}
              {entry.actor.name ?? t(`actorTypes.${entry.actor.type}`)}
            </p>
          </li>
        ))}
      </ol>
    </>
  );
}

function Attachments({ complaint }: { complaint: StaffComplaintDetail }) {
  const { t, i18n } = useTranslation();
  if (complaint.attachments.length === 0) {
    return (
      <>
        <span className="text-ink-muted">{t('caseView.noFiles')}</span>
      </>
    );
  }
  return (
    <>
      <ul className="space-y-2">
        {complaint.attachments.map((file) => (
          <li key={file.id} className="break-words">
            <a
              href={attachmentUrl(complaint.id, file.id)}
              download={file.name}
              className="font-semibold"
              onClick={(event) => {
                // Fetch it ourselves so a failure is explained here, not on a raw error page.
                event.preventDefault();
                api
                  .download(attachmentUrl(complaint.id, file.id), file.name)
                  .catch((error: unknown) => toast.error(errorMessage(t, error)));
              }}
            >
              {file.name}
            </a>{' '}
            <span className="text-ink-muted text-sm">
              ({formatFileSize(file.sizeBytes, i18n.language)})
            </span>
            <span className="text-ink-muted block text-sm">
              {file.uploadedBy
                ? t('caseView.fileAddedBy', {
                    name: file.uploadedBy.name,
                    date: formatDateTime(file.addedAt, i18n.language),
                  })
                : t('caseView.fileFromReporter')}
            </span>
          </li>
        ))}
        <li className="text-ink-muted text-sm">{t('caseView.downloadAudited')}</li>
      </ul>
    </>
  );
}

export function ComplaintDetailPage() {
  const { t, i18n } = useTranslation();
  const { id = '' } = useParams();
  const complaint = useStaffComplaint(id);

  const back = (
    <Link to="/app/complaints" className="mb-4 inline-flex min-h-6 items-center gap-1 text-base">
      <Icon name="chevronLeft" className="size-4" />
      {t('complaints.backToList')}
    </Link>
  );

  if (complaint.isPending) {
    return (
      <>
        {back}
        <p>{t('common.loading')}</p>
      </>
    );
  }
  if (complaint.isError) {
    return (
      <>
        {back}
        <QueryError error={complaint.error} onRetry={() => void complaint.refetch()} />
      </>
    );
  }

  const c = complaint.data;
  const lang = i18n.language;
  const notGiven = <span className="text-ink-muted">{t('caseView.notGiven')}</span>;
  const notAnswered = <span className="text-ink-muted">{t('caseView.notAnswered')}</span>;
  // Null: the reporter did not answer (a tip needs only its description).
  const yesNo = (value: boolean | null) =>
    value === null ? notAnswered : value ? t('submit.yes') : t('submit.no');
  const tipTypes = [
    ...c.tipTypes.map((type) => localized(type.name, lang)),
    ...(c.otherTipType ? [`${t('submit.otherTipType')}: ${c.otherTipType}`] : []),
  ];
  const harms = [
    ...(c.harmToInstitution ? [t('submit.harmToInstitution')] : []),
    ...(c.harmToPeople ? [t('submit.harmToPeople')] : []),
    ...(c.otherHarm ? [c.otherHarm] : []),
  ];

  return (
    <>
      <title>{`${c.referenceNumber} | ${t('common.serviceName')}`}</title>
      {back}
      <div className="mb-6">
        <p className="text-ink-muted text-base font-semibold">{c.referenceNumber}</p>
        <h1 className="mt-1 text-2xl leading-tight font-bold break-words sm:text-3xl">
          {tipTypes.join(', ')}
        </h1>
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <StatusTag status={c.status} />
          <KindTag kind={c.kind} />
          {c.tipTypes.some((type) => type.isSensitive) && (
            <Tag tone="danger">{t('complaints.sensitive')}</Tag>
          )}
          {c.isAnonymous && <Tag>{t('complaints.anonymous')}</Tag>}
          {c.incidentStatus === 'ONGOING' && <Tag tone="danger">{t('caseView.ongoing')}</Tag>}
        </div>
      </div>

      <div className="grid gap-8 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
        <div className="min-w-0">
          {/* What was reported comes first; the work on it follows. */}
          <h2 className="mb-2 text-lg font-bold">{t('caseView.description')}</h2>
          <p className="mb-8 break-words whitespace-pre-wrap">{c.description}</p>
          <CaseResolution complaint={c} />
          <CommitteeOpinionForm complaint={c} />

          <h2 className="mb-2 text-lg font-bold">{t('caseView.wrongdoing')}</h2>
          <SummaryList
            rows={[
              {
                key: 'workUnit',
                label: t('caseView.workUnit'),
                value: c.workUnit ? localized(c.workUnit.name, lang) : notAnswered,
              },
              {
                key: 'occurredOn',
                label: t('caseView.occurredOn'),
                value: c.occurredOn ? formatCalendarDate(c.occurredOn, lang) : notGiven,
              },
              {
                key: 'incidentStatus',
                label: t('caseView.incidentStatus'),
                value: c.incidentStatus ? t(`submit.incident.${c.incidentStatus}`) : notAnswered,
              },
              { key: 'suspects', label: t('caseView.suspects'), value: c.suspectNames ?? notGiven },
              {
                key: 'suspectWorkUnit',
                label: t('caseView.suspectWorkUnit'),
                value: c.suspectWorkUnit ? localized(c.suspectWorkUnit.name, lang) : notGiven,
              },
              {
                key: 'loss',
                label: t('caseView.estimatedLoss'),
                value: c.estimatedLossBirr
                  ? t('caseView.birr', { amount: formatNumber(Number(c.estimatedLossBirr), lang) })
                  : notGiven,
              },
              {
                key: 'harm',
                label: t('caseView.harm'),
                value: harms.length > 0 ? harms.join('; ') : notGiven,
              },
            ]}
          />

          <h2 className="mt-8 mb-2 text-lg font-bold">{t('caseView.evidenceTitle')}</h2>
          <SummaryList
            rows={[
              {
                key: 'evidence',
                label: t('caseView.evidence'),
                value: c.evidence ? t(`submit.evidenceOption.${c.evidence}`) : notAnswered,
              },
              ...(c.evidenceNote
                ? [
                    {
                      key: 'evidenceNote',
                      label: t('caseView.evidenceNote'),
                      value: c.evidenceNote,
                    },
                  ]
                : []),
              { key: 'files', label: t('caseView.files'), value: <Attachments complaint={c} /> },
              { key: 'witnesses', label: t('caseView.witnesses'), value: yesNo(c.hasWitnesses) },
            ]}
          />
          {c.canAddFiles && (
            <section className="border-line-soft mt-6 rounded-[var(--radius-card)] border p-4 [&_form]:mt-0 [&>form>div]:mb-4">
              <AddFiles complaintId={c.id} />
            </section>
          )}

          <div className="mt-8">
            <CaseReplies complaint={c} />
            <CaseFeedback complaint={c} />
            <CaseNotes complaint={c} />
          </div>

          <h2 className="mb-2 text-lg font-bold">{t('caseView.otherDetails')}</h2>
          <SummaryList
            rows={[
              {
                key: 'reportedElsewhere',
                label: t('caseView.reportedElsewhere'),
                value: c.reportedElsewhere
                  ? (c.reportedElsewhereTo ?? t('submit.yes'))
                  : yesNo(c.reportedElsewhere),
              },
              {
                key: 'conflict',
                label: t('caseView.conflictOfInterest'),
                value: yesNo(c.hasConflictOfInterest),
              },
              { key: 'channel', label: t('complaints.channel'), value: t(`channels.${c.channel}`) },
              {
                key: 'received',
                label: t('complaints.received'),
                value: formatDateTime(c.receivedAt, lang),
              },
              {
                key: 'statusChanged',
                label: t('caseView.statusChanged'),
                value: formatDateTime(c.statusChangedAt, lang),
              },
            ]}
          />
        </div>

        <div className="min-w-0 space-y-8">
          <CaseHandling complaint={c} />
          <section className="bg-surface-muted rounded-[var(--radius-control)] p-4">
            <h2 className="mb-2 text-lg font-bold">{t('caseView.complainant')}</h2>
            {c.complainant ? (
              <dl className="space-y-2">
                <div>
                  <dt className="text-ink-muted text-sm">{t('caseView.name')}</dt>
                  <dd className="break-words">{c.complainant.name ?? t('caseView.notGiven')}</dd>
                </div>
                {c.complainant.phone && (
                  <div>
                    <dt className="text-ink-muted text-sm">{t('caseView.phone')}</dt>
                    <dd>
                      <a href={`tel:${c.complainant.phone}`}>{c.complainant.phone}</a>
                    </dd>
                  </div>
                )}
                {c.complainant.email && (
                  <div>
                    <dt className="text-ink-muted text-sm">{t('caseView.email')}</dt>
                    <dd className="break-all">
                      <a href={`mailto:${c.complainant.email}`}>{c.complainant.email}</a>
                    </dd>
                  </div>
                )}
              </dl>
            ) : c.identityHidden && !c.isAnonymous ? (
              <p>{t('caseView.identityHidden')}</p>
            ) : (
              <p>{t('caseView.anonymousBody')}</p>
            )}
            {c.complainant && (
              <p className="mt-3 text-sm font-semibold">{t('caseView.confidentialNote')}</p>
            )}
            <p className="text-ink-muted mt-3 text-sm">{t('caseView.viewAudited')}</p>
            <NewTrackingCode complaint={c} />
          </section>

          <section>
            <h2 className="mb-3 text-lg font-bold">{t('caseView.history')}</h2>
            <HistoryList entries={c.history} />
          </section>
        </div>
      </div>
    </>
  );
}
