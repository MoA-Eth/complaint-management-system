import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { api } from '@/api/client';
import { useSearchParams } from 'react-router';
import { COMPLAINT_STATUSES, REPORT_KINDS, useAllCategories } from '@/api/complaints';
import {
  CHANNELS,
  PRIORITIES,
  REPORT_FILTERS,
  REPORT_FORMATS,
  reportDownloadUrl,
  useAdminWorkUnits,
  useAssignees,
  useReportSummary,
  type ReportFilters,
} from '@/api/staff';
import { ResultBar } from '@/components/staff/Pagination';
import { PageToolbar, useFilterChips, type ToolbarFilter } from '@/features/lists/PageToolbar';
import { localized } from '@/lib/format';
import { StatTile } from '@/components/staff/charts';
import {
  DateInput,
  PageHeader,
  SmallButton,
  Tag,
  tdClass,
  thClass,
} from '@/components/staff/controls';
import { QueryError } from '@/components/staff/QueryError';
import { toast } from '@/components/staff/Toasts';
import { errorMessage } from '@/lib/errors';
import { formatCalendarDate, formatDateTime, formatNumber } from '@/lib/format';

const DATE = /^\d{4}-\d{2}-\d{2}$/;

/** Today in Addis Ababa, as YYYY-MM-DD. */
function addisToday(now = new Date()): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Addis_Ababa' }).format(now);
}

const iso = (year: number, month: number, day: number) =>
  new Date(Date.UTC(year, month, day)).toISOString().slice(0, 10);

type Preset = 'thisMonth' | 'lastMonth' | 'lastQuarter' | 'thisYear';
const PRESETS: Preset[] = ['thisMonth', 'lastMonth', 'lastQuarter', 'thisYear'];

/** Calendar periods; the current ones run up to today. */
export function presetRange(preset: Preset, today: string): { from: string; to: string } {
  const year = Number(today.slice(0, 4));
  const m = Number(today.slice(5, 7)) - 1;
  if (preset === 'thisMonth') return { from: iso(year, m, 1), to: today };
  if (preset === 'lastMonth') return { from: iso(year, m - 1, 1), to: iso(year, m, 0) };
  if (preset === 'lastQuarter') {
    const start = Math.floor(m / 3) * 3 - 3;
    return { from: iso(year, start, 1), to: iso(year, start + 3, 0) };
  }
  return { from: iso(year, 0, 1), to: today };
}

export function ReportsPage() {
  const { t, i18n } = useTranslation();
  const [params, setParams] = useSearchParams();
  const [downloading, setDownloading] = useState(false);
  const download = (format: (typeof REPORT_FORMATS)[number]) => {
    setDownloading(true);
    api
      .download(
        reportDownloadUrl(format, from, to, filters),
        `complaints-report-${from}-to-${to}.${format}`,
      )
      .catch((error: unknown) => toast.error(errorMessage(t, error)))
      .finally(() => setDownloading(false));
  };
  const today = addisToday();
  const fallback = presetRange('thisMonth', today);
  const from = params.get('from') ?? fallback.from;
  const to = params.get('to') ?? fallback.to;

  const complete = DATE.test(from) && DATE.test(to);
  const ordered = complete && from <= to;
  const filters: ReportFilters = Object.fromEntries(
    REPORT_FILTERS.flatMap((key) => {
      const value = params.get(key);
      return value ? [[key, value]] : [];
    }),
  );
  const report = useReportSummary(from, to, filters, ordered);
  const categories = useAllCategories();
  const workUnits = useAdminWorkUnits();
  const assignees = useAssignees();
  const setFilter = (key: (typeof REPORT_FILTERS)[number]) => (value: string) =>
    setParams(
      (current) => {
        const copy = new URLSearchParams(current);
        if (value) copy.set(key, value);
        else copy.delete(key);
        return copy;
      },
      { replace: true },
    );
  const select = (
    key: (typeof REPORT_FILTERS)[number],
    label: string,
    options: { value: string; label: string }[],
  ): ToolbarFilter => ({
    kind: 'select',
    id: `report-${key}`,
    label,
    allLabel: t('complaints.all'),
    value: filters[key] ?? '',
    onChange: setFilter(key),
    options,
  });
  const toolbarFilters: ToolbarFilter[] = [
    select(
      'kind',
      t('complaints.kind'),
      REPORT_KINDS.map((k) => ({ value: k, label: t(`kinds.${k}`) })),
    ),
    select(
      'tipTypeId',
      t('complaints.tipType'),
      (categories.data ?? []).map((c) => ({
        value: c.id,
        label: localized(c.name, i18n.language),
      })),
    ),
    select(
      'workUnitId',
      t('reports.department'),
      (workUnits.data ?? []).map((u) => ({ value: u.id, label: localized(u.name, i18n.language) })),
    ),
    select(
      'status',
      t('complaints.status'),
      COMPLAINT_STATUSES.map((s) => ({ value: s, label: t(`status.${s}`) })),
    ),
    select(
      'priority',
      t('priority.label'),
      PRIORITIES.map((p) => ({ value: p, label: t(`priority.${p}`) })),
    ),
    select(
      'assigneeId',
      t('reports.officer'),
      (assignees.data ?? []).map((person) => ({ value: person.id, label: person.name })),
    ),
    select(
      'channel',
      t('complaints.channel'),
      CHANNELS.map((c) => ({ value: c, label: t(`channels.${c}`) })),
    ),
  ];
  const chips = useFilterChips(toolbarFilters);
  const clearFilters = () =>
    setParams(
      (current) => {
        const copy = new URLSearchParams(current);
        for (const key of REPORT_FILTERS) copy.delete(key);
        return copy;
      },
      { replace: true },
    );
  const data = ordered ? report.data : undefined;

  const setPeriod = (next: { from?: string; to?: string }) =>
    setParams(
      (current) => {
        const copy = new URLSearchParams(current);
        copy.set('from', next.from ?? from);
        copy.set('to', next.to ?? to);
        return copy;
      },
      { replace: true },
    );
  const activePreset = PRESETS.find((preset) => {
    const range = presetRange(preset, today);
    return range.from === from && range.to === to;
  });

  // The same names the filter menu shows.
  const shownValue = (key: (typeof REPORT_FILTERS)[number], value: string, label: string) => {
    const menu = toolbarFilters[REPORT_FILTERS.indexOf(key)];
    return menu?.kind === 'select'
      ? (menu.options.find((option) => option.value === value)?.label ?? label)
      : label;
  };
  const filterText = (key: (typeof REPORT_FILTERS)[number], value: string, label: string) =>
    `${toolbarFilters[REPORT_FILTERS.indexOf(key)]?.label ?? key}: ${shownValue(key, value, label)}`;

  const percent = (count: number) =>
    data && data.totals.received > 0
      ? t('reports.percentOfReceived', {
          percent: Math.round((count / data.totals.received) * 100),
        })
      : undefined;

  return (
    <>
      <PageHeader
        title={t('reports.title')}
        description={t('reports.description')}
        actions={
          <div className="flex flex-wrap gap-2 print:hidden">
            {REPORT_FORMATS.map((format, i) => (
              <SmallButton
                key={format}
                variant={i === 0 ? 'primary' : 'neutral'}
                icon="download"
                isDisabled={!data || downloading}
                onPress={() => download(format)}
              >
                {t(`reports.downloadAs.${format}`)}
              </SmallButton>
            ))}
            <SmallButton variant="neutral" isDisabled={!data} onPress={() => window.print()}>
              {t('reports.print')}
            </SmallButton>
          </div>
        }
      />

      <PageToolbar filters={toolbarFilters} />
      {chips.length > 0 && (
        <ResultBar
          summary={t('reports.filtered')}
          onClear={clearFilters}
          clearLabel={t('lists.clearFilters')}
          chips={chips}
        />
      )}

      <section
        aria-labelledby="report-period"
        className="border-line-soft mb-6 rounded-[var(--radius-card)] border p-4 print:hidden"
      >
        <h2 id="report-period" className="text-lg font-semibold">
          {t('reports.period')}
        </h2>
        <fieldset className="mt-3 flex flex-wrap gap-2">
          <legend className="sr-only">{t('reports.presets')}</legend>
          {PRESETS.map((preset) => (
            <SmallButton
              key={preset}
              variant={activePreset === preset ? 'primary' : 'secondary'}
              aria-pressed={activePreset === preset}
              onPress={() => setPeriod(presetRange(preset, today))}
            >
              {t(`reports.${preset}`)}
            </SmallButton>
          ))}
        </fieldset>
        <div className="mt-4 grid max-w-md grid-cols-2 gap-3">
          <DateInput
            id="report-from"
            label={t('reports.from')}
            value={from}
            onChange={(value) => setPeriod({ from: value })}
          />
          <DateInput
            id="report-to"
            label={t('reports.to')}
            value={to}
            onChange={(value) => setPeriod({ to: value })}
          />
        </div>
        {!complete && <p className="text-ink-muted mt-3">{t('reports.pickDates')}</p>}
        {complete && !ordered && (
          <p role="alert" className="text-error mt-3 font-semibold">
            {t('reports.badRange')}
          </p>
        )}
      </section>

      {ordered && report.isPending && <p>{t('common.loading')}</p>}
      {ordered && report.isError && (
        <QueryError error={report.error} onRetry={() => void report.refetch()} />
      )}

      {data && (
        <section aria-labelledby="report-heading" aria-busy={report.isFetching}>
          <h2 id="report-heading" className="text-xl font-semibold">
            {t('reports.heading', {
              from: formatCalendarDate(data.from, i18n.language),
              to: formatCalendarDate(data.to, i18n.language),
            })}
          </h2>
          {data.filters.length > 0 && (
            <p className="mt-1">
              {t('reports.filteredBy', {
                filters: data.filters.map((f) => filterText(f.key, f.value, f.label)).join('; '),
              })}
            </p>
          )}
          <p className="text-ink-muted mt-1">
            {t('reports.generated', { time: formatDateTime(data.generatedAt, i18n.language) })}
          </p>

          <div className="mt-4 grid grid-cols-2 gap-4 md:grid-cols-3 xl:grid-cols-4 print:grid-cols-4">
            <StatTile label={t('reports.received')} value={data.totals.received} />
            <StatTile
              label={t('kindsPlural.COMPLAINT')}
              value={data.totals.complaints}
              note={percent(data.totals.complaints)}
            />
            <StatTile
              label={t('kindsPlural.TIP')}
              value={data.totals.tips}
              note={percent(data.totals.tips)}
            />
            <StatTile
              label={t('reports.open')}
              value={data.totals.open}
              note={percent(data.totals.open)}
            />
            <StatTile
              label={t('reports.resolved')}
              value={data.totals.resolved}
              note={percent(data.totals.resolved)}
            />
            <StatTile
              label={t('reports.rejected')}
              value={data.totals.rejected}
              note={percent(data.totals.rejected)}
            />
            <StatTile
              label={t('reports.anonymous')}
              value={data.totals.anonymous}
              note={percent(data.totals.anonymous)}
            />
            <StatTile
              label={t('reports.sensitive')}
              value={data.totals.sensitive}
              note={percent(data.totals.sensitive)}
            />
            <StatTile
              label={t('reports.averageDays')}
              value={data.averageDaysToClose ?? 0}
              display={
                data.averageDaysToClose === null
                  ? t('reports.notYet')
                  : t('reports.days', {
                      days: formatNumber(data.averageDaysToClose, i18n.language),
                    })
              }
            />
          </div>
          <ReportTable
            selection={[
              [t('reports.from'), formatCalendarDate(data.from, i18n.language), false],
              [t('reports.to'), formatCalendarDate(data.to, i18n.language), false],
              ...toolbarFilters.map((menu, i): [string, string, boolean] => {
                const chosen = data.filters.find((f) => f.key === REPORT_FILTERS[i]);
                return [
                  menu.label,
                  chosen ? shownValue(chosen.key, chosen.value, chosen.label) : t('reports.all'),
                  Boolean(chosen),
                ];
              }),
            ]}
            results={[
              [t('reports.received'), formatNumber(data.totals.received, i18n.language)],
              [t('kindsPlural.COMPLAINT'), formatNumber(data.totals.complaints, i18n.language)],
              [t('kindsPlural.TIP'), formatNumber(data.totals.tips, i18n.language)],
              [t('reports.open'), formatNumber(data.totals.open, i18n.language)],
              [t('reports.resolved'), formatNumber(data.totals.resolved, i18n.language)],
              [t('reports.rejected'), formatNumber(data.totals.rejected, i18n.language)],
              [t('reports.anonymous'), formatNumber(data.totals.anonymous, i18n.language)],
              [t('reports.sensitive'), formatNumber(data.totals.sensitive, i18n.language)],
              [
                t('reports.averageDays'),
                data.averageDaysToClose === null
                  ? t('reports.notYet')
                  : t('reports.days', {
                      days: formatNumber(data.averageDaysToClose, i18n.language),
                    }),
              ],
            ]}
          />
          <p className="text-ink-muted mt-4 text-sm print:hidden">{t('reports.downloadNote')}</p>
        </section>
      )}
    </>
  );
}

/**
 * The report as the download lays it out: what was chosen (every filter, "All" where none), then
 * the counts. Chosen filters are marked so people can check them before downloading.
 */
function ReportTable({
  selection,
  results,
}: {
  selection: [label: string, value: string, filtered: boolean][];
  results: [label: string, value: string][];
}) {
  const { t } = useTranslation();
  const group = (title: string) => (
    <tr>
      <th colSpan={2} scope="colgroup" className={`${thClass} bg-surface-muted text-left`}>
        {title}
      </th>
    </tr>
  );
  return (
    <section aria-labelledby="report-table" className="mt-8">
      <h3 id="report-table" className="text-lg font-semibold">
        {t('reports.tableTitle')}
      </h3>
      <p className="text-ink-muted mt-1 text-base print:hidden">{t('reports.tableLead')}</p>
      <div className="mt-3 overflow-x-auto">
        <table
          aria-labelledby="report-table"
          className="w-full max-w-3xl min-w-[18rem] border-collapse text-base"
        >
          <thead>
            <tr>
              <th scope="col" className={`${thClass} text-left`}>
                {t('reports.measure')}
              </th>
              <th scope="col" className={`${thClass} text-left`}>
                {t('reports.value')}
              </th>
            </tr>
          </thead>
          <tbody>
            {group(t('reports.selection'))}
            {selection.map(([label, value, filtered]) => (
              <tr key={label} className={filtered ? 'bg-[#eef4fb]' : undefined}>
                <th scope="row" className={`${tdClass} text-left font-normal`}>
                  {label}
                </th>
                <td className={tdClass}>
                  <span className="flex flex-wrap items-center gap-2">
                    <span className={filtered ? 'font-semibold' : 'text-ink-muted'}>{value}</span>
                    {filtered && <Tag tone="info">{t('reports.filteredTag')}</Tag>}
                  </span>
                </td>
              </tr>
            ))}
            {group(t('reports.results'))}
            {results.map(([label, value]) => (
              <tr key={label}>
                <th scope="row" className={`${tdClass} text-left font-normal`}>
                  {label}
                </th>
                <td className={`${tdClass} font-semibold tabular-nums`}>{value}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}
