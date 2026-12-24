import { useTranslation } from 'react-i18next';
import { SMS_REQUESTS, useSmsStatus, type SmsPeriod } from '@/api/staff';
import { formatDateTime, formatNumber } from '@/lib/format';
import { Icon } from './Icon';
import { Tag, tdClass, thClass } from './controls';

/** Rows of the counts table: what each period's number is. */
type RowKey =
  | `received.${(typeof SMS_REQUESTS)[number]}`
  | 'ignored.REPEAT'
  | 'ignored.HOURLY_LIMIT'
  | 'replies'
  | 'updates'
  | 'delivered'
  | 'failed'
  | 'pending'
  | 'waiting';

const ROWS: { key: RowKey; value: (period: SmsPeriod) => number; sub?: boolean }[] = [
  ...SMS_REQUESTS.map((request) => ({
    key: `received.${request}` as const,
    value: (period: SmsPeriod) => period.received[request],
  })),
  // Under "Ignored": why it was not answered.
  { key: 'ignored.REPEAT', value: (period) => period.ignored.REPEAT, sub: true },
  { key: 'ignored.HOURLY_LIMIT', value: (period) => period.ignored.HOURLY_LIMIT, sub: true },
  { key: 'replies', value: (period) => period.replies },
  { key: 'updates', value: (period) => period.updates },
  { key: 'delivered', value: (period) => period.delivery.delivered },
  { key: 'failed', value: (period) => period.delivery.failed },
  { key: 'pending', value: (period) => period.delivery.pending },
  { key: 'waiting', value: (period) => period.delivery.waiting },
];

/**
 * Whether SMS works and how much it is used (Settings, administrators). Read-only: the link is
 * set up in the server's settings file. Shows counts only, never numbers or message text.
 */
export function SmsStatusCard() {
  const { t, i18n } = useTranslation();
  const lang = i18n.language;
  const { data, isPending, isError } = useSmsStatus();

  let state;
  if (isPending) state = <p className="text-ink-muted">{t('common.loading')}</p>;
  else if (isError) state = <p className="text-ink-muted">{t('sms.unavailable')}</p>;
  else if (!data.enabled) {
    state = (
      <p className="flex flex-wrap items-center gap-2">
        <Tag>{t('sms.off')}</Tag>
        <span className="text-ink-muted text-base">{t('sms.offHint')}</span>
      </p>
    );
  } else if (data.connectedSince) {
    state = (
      <p className="flex flex-wrap items-center gap-2">
        <Tag tone="success">{t('sms.connected')}</Tag>
        <span className="text-ink-muted text-base">
          {t('sms.since', { time: formatDateTime(data.connectedSince, lang) })}
        </span>
      </p>
    );
  } else {
    state = (
      <p className="flex flex-wrap items-center gap-2">
        <Tag tone="danger">{t('sms.disconnected')}</Tag>
        <span className="text-ink-muted text-base">
          {data.problem ? t(`sms.problem.${data.problem.kind}`) : t('sms.connecting')}
        </span>
      </p>
    );
  }

  return (
    <section
      aria-labelledby="sms-status"
      className="bg-surface border-line mt-6 rounded-[var(--radius-card)] border p-4 sm:p-5"
    >
      <h2 id="sms-status" className="flex items-center gap-2 text-lg font-bold">
        <Icon name="phone" />
        {t('sms.title')}
        {data?.shortCode && (
          <span className="text-ink-muted text-base font-normal">
            {t('sms.shortCode', { code: data.shortCode })}
          </span>
        )}
      </h2>
      <p className="text-ink-muted mt-1 mb-3 text-base">{t('sms.body')}</p>
      {state}
      {data?.enabled && (
        <div className="mt-4 overflow-x-auto">
          <table className="w-full min-w-[20rem] border-collapse text-base">
            <caption className="sr-only">{t('sms.tableCaption')}</caption>
            <thead>
              <tr>
                <th className={`${thClass} text-left`} scope="col">
                  {t('sms.message')}
                </th>
                {data.periods.map((period) => (
                  <th key={period.days} className={`${thClass} text-right`} scope="col">
                    {t('sms.lastDays', { count: period.days })}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {ROWS.map((row) => (
                <tr key={row.key}>
                  <th
                    className={`${tdClass} text-left font-normal ${row.sub ? 'text-ink-muted pl-8' : ''}`}
                    scope="row"
                  >
                    {t(`sms.rows.${row.key}`)}
                  </th>
                  {data.periods.map((period) => (
                    <td key={period.days} className={`${tdClass} text-right tabular-nums`}>
                      {formatNumber(row.value(period), lang)}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
