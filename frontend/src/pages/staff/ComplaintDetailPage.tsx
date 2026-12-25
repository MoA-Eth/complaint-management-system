import type { TFunction } from 'i18next';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useParams } from 'react-router';
import { Tab, TabList, TabPanel, Tabs } from 'react-aria-components';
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
import { KindTag } from '@/features/cases/KindTag';
import { PriorityTag } from '@/features/cases/Priority';
import {
  CaseAppeal,
  CaseHandling,
  CaseSteps,
  CaseNotes,
  CaseFeedback,
  CaseReplies,
  CaseOfficerInformation,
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

/** A bordered box, like the cards in the side column. */
const card = 'bg-surface border-line-soft rounded-[var(--radius-card)] border p-4';

/** A tab: slate text, a brand-coloured underline when chosen. */
const tabClass =
  '-mb-px shrink-0 cursor-default border-b-2 border-transparent px-3 py-2 text-base font-semibold whitespace-nowrap ' +
  'text-ink-muted outline-none data-[hovered]:text-ink data-[selected]:border-brand data-[selected]:text-brand ' +
  'data-[focus-visible]:outline-2 data-[focus-visible]:outline-focus-ring';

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
            {file.label && <span className="text-ink block text-sm">{file.label}</span>}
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
    <Link to="/complaints" className="mb-4 inline-flex min-h-6 items-center gap-1 text-base">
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
      {/* The steps sit in the free space beside the title, in view without scrolling. */}
      <div className="mb-6 flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
        <div className="min-w-0">
          <p className="text-ink-muted text-base font-semibold">{c.referenceNumber}</p>
          <h1 className="mt-1 text-2xl leading-tight font-bold break-words sm:text-3xl">
            {tipTypes.length > 0 ? tipTypes.join(', ') : t(`kinds.${c.kind}`)}
          </h1>
          <p className="text-ink-muted mt-1">
            {t('caseView.receivedLine', {
              date: formatDateTime(c.receivedAt, lang),
              channel: t(`channels.${c.channel}`),
            })}
            {c.workUnit && ` · ${localized(c.workUnit.name, lang)}`}
          </p>
          <div className="mt-3 flex flex-wrap items-center gap-2">
            <StatusTag status={c.status} hint />
            <PriorityTag priority={c.priority} />
            <KindTag kind={c.kind} />
            {c.tipTypes.some((type) => type.isSensitive) && (
              <Tag tone="danger" hint={t('hints.sensitive')}>
                {t('complaints.sensitive')}
              </Tag>
            )}
            {c.isAnonymous && <Tag hint={t('hints.anonymous')}>{t('complaints.anonymous')}</Tag>}
            {c.incidentStatus === 'ONGOING' && <Tag tone="danger">{t('caseView.ongoing')}</Tag>}
            {c.escalatedAt && (
              <Tag tone="danger" hint={t('hints.escalated')}>
                {t('complaints.escalated')}
              </Tag>
            )}
          </div>
        </div>
        <div className="lg:max-w-[55%] lg:pt-7">
          <CaseSteps complaint={c} />
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <div className="bg-surface border-line-soft min-w-0 space-y-6 rounded-[var(--radius-card)] border p-4 sm:p-6">
          {/* What was reported comes first; the work on it follows. */}
          <section aria-labelledby="case-summary" className={card}>
            <h2 id="case-summary" className="mb-2 text-lg font-bold">
              {t('caseView.description')}
            </h2>
            <p className="break-words whitespace-pre-wrap">{c.description}</p>
            <h3 className="mt-6 mb-2 font-bold">{t('caseView.files')}</h3>
            <Attachments complaint={c} />
          </section>

          <CaseAppeal complaint={c} />
          <CaseResolution complaint={c} />
          {c.decisionResponses.length > 0 && (
            <section aria-labelledby="paper-decisions" className={card}>
              <h2 id="paper-decisions" className="mb-3 text-lg font-bold">
                {t('decisionResponse.recordedDecisions')}
              </h2>
              <ol className="space-y-4">
                {c.decisionResponses.map((response) => (
                  <li
                    key={response.id}
                    className="border-rule border-t pt-3 first:border-0 first:pt-0"
                  >
                    <p className="text-ink-muted text-sm">
                      {t('decisionResponse.decisionDate')}:{' '}
                      {formatCalendarDate(response.decisionDate, lang)}
                      {' · '}
                      {response.recordedBy.name}
                    </p>
                    <p className="mt-1 break-words whitespace-pre-wrap">{response.decisionTaken}</p>
                    {response.remark && (
                      <p className="text-ink-muted mt-2 break-words whitespace-pre-wrap">
                        {t('decisionResponse.remark')}: {response.remark}
                      </p>
                    )}
                  </li>
                ))}
              </ol>
            </section>
          )}

          <Tabs>
            <TabList
              aria-label={t('caseView.sections')}
              className="border-line-soft mb-4 flex flex-wrap gap-x-1 border-b"
            >
              <Tab id="details" className={tabClass}>
                {t('caseView.detailsTab')}
              </Tab>
              <Tab id="notes" className={tabClass}>
                {t('caseView.notesTab', { count: c.notes.length })}
              </Tab>
              <Tab id="history" className={tabClass}>
                {t('caseView.historyTab', { count: c.history.length })}
              </Tab>
            </TabList>

            {/* Kept mounted, so a half-written note survives a look at the history. */}
            <TabPanel id="details" shouldForceMount className="data-[inert]:hidden">
              <CaseReplies complaint={c} />
              <CaseFeedback complaint={c} />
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
                    value: c.incidentStatus
                      ? t(`submit.incident.${c.incidentStatus}`)
                      : notAnswered,
                  },
                  {
                    key: 'suspects',
                    label: t('caseView.suspects'),
                    value: c.suspectNames ?? notGiven,
                  },
                  {
                    key: 'suspectWorkUnit',
                    label: t('caseView.suspectWorkUnit'),
                    value: c.suspectWorkUnit ? localized(c.suspectWorkUnit.name, lang) : notGiven,
                  },
                  {
                    key: 'loss',
                    label: t('caseView.estimatedLoss'),
                    value: c.estimatedLossBirr
                      ? t('caseView.birr', {
                          amount: formatNumber(Number(c.estimatedLossBirr), lang),
                        })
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
                  {
                    key: 'witnesses',
                    label: t('caseView.witnesses'),
                    value: yesNo(c.hasWitnesses),
                  },
                ]}
              />

              <h2 className="mt-8 mb-2 text-lg font-bold">{t('caseView.otherDetails')}</h2>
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
                  {
                    key: 'statusChanged',
                    label: t('caseView.statusChanged'),
                    value: formatDateTime(c.statusChangedAt, lang),
                  },
                ]}
              />
            </TabPanel>
            <TabPanel id="notes" shouldForceMount className="data-[inert]:hidden">
              <CaseNotes complaint={c} />
            </TabPanel>
            <TabPanel id="history" shouldForceMount className="data-[inert]:hidden">
              <HistoryList entries={c.history} />
            </TabPanel>
          </Tabs>
        </div>

        <div className="min-w-0 space-y-6">
          <CaseHandling complaint={c} />
          <CaseOfficerInformation complaint={c} />
        </div>
      </div>
    </>
  );
}
