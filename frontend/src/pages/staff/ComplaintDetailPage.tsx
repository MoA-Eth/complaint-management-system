import { useTranslation } from 'react-i18next';
import { Link, useParams } from 'react-router';
import { useStaffComplaint, type HistoryEntry } from '@/api/staff';
import { Icon } from '@/components/staff/Icon';
import { QueryError } from '@/components/staff/QueryError';
import { Tag } from '@/components/staff/controls';
import { StatusTag } from '@/components/ui/StatusTag';
import { SummaryList } from '@/components/ui/SummaryList';
import { actionLabel } from '@/features/audit/actions';
import { formatDateTime, localized } from '@/lib/format';

function HistoryList({ entries }: { entries: HistoryEntry[] }) {
  const { t, i18n } = useTranslation();
  return (
    <ol className="border-rule border-l-2 pl-5">
      {entries.map((entry) => (
        <li key={entry.id} className="relative pb-5 last:pb-0">
          <span
            aria-hidden
            className="bg-ink absolute top-2 -left-[27px] size-3 rounded-full ring-2 ring-white"
          />
          <p className="font-semibold">{actionLabel(t, entry.action)}</p>
          <p className="text-ink-muted text-sm">
            {formatDateTime(entry.occurredAt, i18n.language)}
            {' · '}
            {entry.actor.name ?? t(`actorTypes.${entry.actor.type}`)}
          </p>
        </li>
      ))}
    </ol>
  );
}

export function ComplaintDetailPage() {
  const { t, i18n } = useTranslation();
  const { id = '' } = useParams();
  const complaint = useStaffComplaint(id);

  const back = (
    <Link to="/app/complaints" className="mb-4 inline-flex items-center gap-1 text-base">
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
  const category = c.category.parent
    ? `${localized(c.category.parent.name, i18n.language)}: ${localized(c.category.name, i18n.language)}`
    : localized(c.category.name, i18n.language);

  return (
    <>
      <title>{`${c.referenceNumber} | ${t('common.serviceName')}`}</title>
      {back}
      <div className="mb-6">
        <p className="text-ink-muted text-base font-semibold">{c.referenceNumber}</p>
        <h1 className="mt-1 text-2xl leading-tight font-bold break-words sm:text-3xl">
          {c.subject}
        </h1>
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <StatusTag status={c.status} />
          {c.category.isSensitive && <Tag tone="danger">{t('complaints.sensitive')}</Tag>}
          {c.isAnonymous && <Tag>{t('complaints.anonymous')}</Tag>}
        </div>
      </div>

      <div className="grid gap-8 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
        <div className="min-w-0">
          <h2 className="mb-2 text-lg font-bold">{t('caseView.description')}</h2>
          <p className="mb-8 break-words whitespace-pre-wrap">{c.description}</p>

          <h2 className="mb-2 text-lg font-bold">{t('caseView.details')}</h2>
          <SummaryList
            rows={[
              { key: 'category', label: t('complaints.category'), value: category },
              { key: 'region', label: t('complaints.region'), value: t(`regions.${c.region}`) },
              {
                key: 'location',
                label: t('caseView.location'),
                value: c.locationDetail ?? (
                  <span className="text-ink-muted">{t('caseView.notGiven')}</span>
                ),
              },
              {
                key: 'office',
                label: t('caseView.office'),
                value: c.relatedOffice ?? (
                  <span className="text-ink-muted">{t('caseView.notGiven')}</span>
                ),
              },
              { key: 'channel', label: t('complaints.channel'), value: t(`channels.${c.channel}`) },
              {
                key: 'received',
                label: t('complaints.received'),
                value: formatDateTime(c.receivedAt, i18n.language),
              },
              {
                key: 'statusChanged',
                label: t('caseView.statusChanged'),
                value: formatDateTime(c.statusChangedAt, i18n.language),
              },
            ]}
          />
        </div>

        <div className="min-w-0 space-y-8">
          <section className="bg-surface-muted p-4">
            <h2 className="mb-2 text-lg font-bold">{t('caseView.complainant')}</h2>
            {c.complainant ? (
              <dl className="space-y-2">
                <div>
                  <dt className="text-ink-muted text-sm">{t('caseView.name')}</dt>
                  <dd className="break-words">{c.complainant.name ?? t('caseView.notGiven')}</dd>
                </div>
                <div>
                  <dt className="text-ink-muted text-sm">{t('caseView.contactBy')}</dt>
                  <dd>{t(`caseView.contact.${c.complainant.preferredContact}`)}</dd>
                </div>
                {c.complainant.phone && (
                  <div>
                    <dt className="text-ink-muted text-sm">{t('caseView.phone')}</dt>
                    <dd>
                      <a href={`tel:${c.complainant.phone}`}>{c.complainant.phone}</a>
                      {c.complainant.smsConsent && (
                        <span className="text-ink-muted block text-sm">
                          {t('caseView.smsConsent')}
                        </span>
                      )}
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
            ) : (
              <p>{t('caseView.anonymousBody')}</p>
            )}
            <p className="text-ink-muted mt-3 text-sm">{t('caseView.viewAudited')}</p>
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
