import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  Button as AriaButton,
  ListBox,
  ListBoxItem,
  Menu,
  MenuItem,
  MenuTrigger,
  Popover,
  Select,
} from 'react-aria-components';
import { api } from '@/api/client';
import { Link, useSearchParams } from 'react-router';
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
  type ReportSummary,
} from '@/api/staff';
import { KindTag } from '@/features/cases/KindTag';
import { Pagination, ResultBar, useShowing } from '@/components/staff/Pagination';
import {
  PageToolbar,
  pillClass,
  useFilterChips,
  type ToolbarFilter,
} from '@/features/lists/PageToolbar';
import { localized } from '@/lib/format';
import { Icon } from '@/components/staff/Icon';
import { DateInput, PageHeader, SmallButton, tdClass, thClass } from '@/components/staff/controls';
import { QueryError } from '@/components/staff/QueryError';
import { toast } from '@/components/staff/Toasts';
import { errorMessage } from '@/lib/errors';
import { formatCalendarDate, formatDateTime, formatMediumDate, formatNumber } from '@/lib/format';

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
  const [customPeriod, setCustomPeriod] = useState(false);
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

  const totals = data?.totals;
  const custom = customPeriod || !activePreset;

  return (
    <>
      <PageHeader
        eyebrow={t('pageGroups.operations')}
        title={t('reports.title')}
        description={t('reports.descriptionShort')}
        actions={
          <MenuTrigger>
            <SmallButton
              variant="primary"
              icon="download"
              isDisabled={!data || downloading}
              className="print:hidden"
            >
              {t('reports.export')}
              <Icon name="chevronDown" className="size-4" />
            </SmallButton>
            <Popover
              placement="bottom end"
              offset={4}
              className="border-line bg-surface min-w-44 rounded-[var(--radius-control)] border py-1 shadow-[0_8px_24px_rgba(25,33,43,0.16)]"
            >
              <Menu
                aria-label={t('reports.export')}
                onAction={(key) => {
                  if (key === 'print') window.print();
                  else {
                    const format = REPORT_FORMATS.find((f) => f === key);
                    if (format) download(format);
                  }
                }}
                className="outline-none"
              >
                {[...REPORT_FORMATS, 'print' as const].map((item) => (
                  <MenuItem
                    key={item}
                    id={item}
                    className="data-[focused]:bg-ghost-hover cursor-default px-3 py-2 text-base outline-none"
                  >
                    {item === 'print' ? t('reports.print') : t(`reports.exportAs.${item}`)}
                  </MenuItem>
                ))}
              </Menu>
            </Popover>
          </MenuTrigger>
        }
      />

      <div className="flex flex-wrap items-start gap-x-2 print:hidden">
        <div className="mb-4 flex flex-wrap items-end gap-2">
          <Select
            aria-label={t('reports.period')}
            selectedKey={custom ? 'custom' : activePreset}
            onSelectionChange={(key) => {
              if (key === 'custom') setCustomPeriod(true);
              else {
                const preset = PRESETS.find((p) => p === key);
                if (preset) {
                  setCustomPeriod(false);
                  setPeriod(presetRange(preset, today));
                }
              }
            }}
            className="shrink-0"
          >
            <AriaButton className={pillClass(true)}>
              <Icon name="calendar" className="size-4" />
              <span>
                {t('reports.period')}:{' '}
                {custom || !activePreset ? t('reports.custom') : t(`reports.${activePreset}`)}
              </span>
              <Icon name="chevronDown" className="size-4" />
            </AriaButton>
            <Popover className="border-line bg-surface min-w-(--trigger-width) rounded-[var(--radius-control)] border py-1 shadow-[0_8px_24px_rgba(25,33,43,0.16)]">
              <ListBox className="outline-none">
                {[...PRESETS, 'custom' as const].map((item) => (
                  <ListBoxItem
                    key={item}
                    id={item}
                    className="data-[focused]:bg-ghost-hover data-[selected]:text-brand cursor-default px-3 py-2 text-base outline-none data-[selected]:font-semibold"
                  >
                    {item === 'custom' ? t('reports.custom') : t(`reports.${item}`)}
                  </ListBoxItem>
                ))}
              </ListBox>
            </Popover>
          </Select>
          {custom && (
            <div className="grid grid-cols-2 gap-2">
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
          )}
        </div>
        <PageToolbar filters={toolbarFilters} />
      </div>
      {!complete && <p className="text-ink-muted mb-4">{t('reports.pickDates')}</p>}
      {complete && !ordered && (
        <p role="alert" className="text-error mb-4 font-semibold">
          {t('reports.badRange')}
        </p>
      )}
      {chips.length > 0 && (
        <ResultBar
          summary={t('reports.filtered')}
          onClear={clearFilters}
          clearLabel={t('lists.clearFilters')}
          chips={chips}
        />
      )}

      {ordered && report.isPending && <p>{t('common.loading')}</p>}
      {ordered && report.isError && (
        <QueryError error={report.error} onRetry={() => void report.refetch()} />
      )}

      {data && totals && (
        <section aria-labelledby="report-heading" aria-busy={report.isFetching}>
          <h2 id="report-heading" className="sr-only">
            {t('reports.heading', {
              from: formatCalendarDate(data.from, i18n.language),
              to: formatCalendarDate(data.to, i18n.language),
            })}
          </h2>
          <p className="text-ink-muted flex items-center gap-1 text-sm">
            {t('reports.periodLine', {
              from: formatCalendarDate(data.from, i18n.language),
              to: formatCalendarDate(data.to, i18n.language),
              time: formatDateTime(data.generatedAt, i18n.language),
            })}
            <span className="inline-flex" title={t('reports.countsHint')}>
              <Icon name="info" className="size-4" />
              <span className="sr-only">{t('reports.countsHint')}</span>
            </span>
          </p>
          {data.filters.length > 0 && (
            <p className="text-ink-muted mt-0.5 text-sm">
              {t('reports.filteredBy', {
                filters: data.filters.map((f) => filterText(f.key, f.value, f.label)).join('; '),
              })}
            </p>
          )}

          <dl className="border-line-soft bg-surface mt-3 grid grid-cols-2 overflow-hidden rounded-[var(--radius-card)] border sm:grid-cols-3 lg:grid-cols-5 print:grid-cols-5">
            <Figure
              label={t('reports.received')}
              value={formatNumber(totals.received, i18n.language)}
              note={t('reports.split', {
                complaints: formatNumber(totals.complaints, i18n.language),
                tips: formatNumber(totals.tips, i18n.language),
              })}
            />
            <Figure
              label={t('reports.open')}
              value={formatNumber(totals.open, i18n.language)}
              note={percent(totals.open)}
            />
            <Figure
              label={t('reports.resolved')}
              value={formatNumber(totals.resolved, i18n.language)}
              note={percent(totals.resolved)}
            />
            <Figure
              label={t('reports.rejected')}
              value={formatNumber(totals.rejected, i18n.language)}
              note={percent(totals.rejected)}
            />
            <Figure
              label={t('reports.averageDays')}
              value={
                data.averageDaysToClose === null
                  ? t('reports.notYet')
                  : t('reports.days', {
                      days: formatNumber(data.averageDaysToClose, i18n.language),
                    })
              }
            />
          </dl>
          <p className="text-ink-muted mt-2 text-sm">
            {t('reports.alsoCounted', {
              anonymous: formatNumber(totals.anonymous, i18n.language),
              sensitive: formatNumber(totals.sensitive, i18n.language),
            })}
          </p>
          <CaseTable data={data} />
          <p className="text-ink-muted mt-4 text-sm print:hidden">{t('reports.downloadNote')}</p>
        </section>
      )}
    </>
  );
}

/** One figure in the summary strip, with a thin rule between figures. */
function Figure({ label, value, note }: { label: string; value: string; note?: string }) {
  return (
    <div className="border-line-soft -mt-px -ml-px border-t border-l px-4 py-3">
      <dt className="text-ink-muted text-sm font-semibold">{label}</dt>
      <dd className="mt-0.5 text-2xl leading-tight font-semibold">{value}</dd>
      {note && <dd className="text-ink-muted text-sm">{note}</dd>}
    </div>
  );
}

/**
 * The cases behind the counts, one row each with basic columns: the same list the downloads
 * contain. Never names, phone numbers or descriptions.
 */
/** Rows on one page of the case table; printing shows them all. */
const CASE_PAGE_SIZE = 25;

function CaseTable({ data }: { data: ReportSummary }) {
  const [chosenPage, setPage] = useState(1);
  // New filters can leave fewer pages than the one chosen.
  const page = Math.min(chosenPage, Math.max(1, Math.ceil(data.cases.length / CASE_PAGE_SIZE)));
  const pageInfo = { total: data.cases.length, page, pageSize: CASE_PAGE_SIZE };
  const showing = useShowing(pageInfo);
  const first = (page - 1) * CASE_PAGE_SIZE;
  const { t, i18n } = useTranslation();
  const language = i18n.language;
  const columns = [
    t('reports.columns.reference'),
    t('reports.columns.received'),
    t('complaints.kind'),
    t('complaints.tipType'),
    t('reports.department'),
    t('complaints.status'),
    t('priority.label'),
    t('reports.officer'),
    t('complaints.channel'),
  ];
  return (
    <section
      aria-labelledby="report-cases"
      className="bg-surface border-line-soft mt-8 rounded-[var(--radius-card)] border p-4 sm:p-5"
    >
      <h3 id="report-cases" className="text-lg font-semibold">
        {t('reports.casesTitle')}
      </h3>
      <p className="text-ink-muted mt-1 text-base">
        {data.cases.length < data.casesTotal
          ? t('reports.casesNewest', {
              shown: formatNumber(data.cases.length, language),
              total: formatNumber(data.casesTotal, language),
            })
          : t('reports.casesLead')}
      </p>
      {data.cases.length === 0 ? (
        <p className="mt-3">{t('reports.noCases')}</p>
      ) : (
        <div className="mt-3 overflow-x-auto">
          <table
            aria-labelledby="report-cases"
            className="w-full min-w-[56rem] border-collapse text-base"
          >
            <thead>
              <tr>
                {columns.map((name) => (
                  <th key={name} scope="col" className={`${thClass} text-left`}>
                    {name}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {data.cases.map((item, index) => (
                <tr
                  key={item.id}
                  className={
                    index < first || index >= first + CASE_PAGE_SIZE ? 'hidden print:table-row' : ''
                  }
                >
                  <th scope="row" className={`${tdClass} text-left font-normal whitespace-nowrap`}>
                    <Link to={`/complaints/${item.id}`}>{item.referenceNumber}</Link>
                  </th>
                  <td className={`${tdClass} whitespace-nowrap`}>
                    {formatMediumDate(item.receivedAt, language)}
                  </td>
                  <td className={tdClass}>
                    <KindTag kind={item.kind} />
                  </td>
                  <td className={tdClass}>
                    {[
                      ...item.types.map((type) => localized(type, language)),
                      ...(item.otherType ? [t('reports.otherType')] : []),
                    ].join(', ') || '–'}
                  </td>
                  <td className={tdClass}>
                    {item.department ? localized(item.department, language) : '–'}
                  </td>
                  <td className={tdClass}>{t(`status.${item.status}`)}</td>
                  <td className={tdClass}>
                    {item.priority ? t(`priority.${item.priority}`) : '–'}
                  </td>
                  <td className={tdClass}>{item.assignee ?? '–'}</td>
                  <td className={tdClass}>{t(`channels.${item.channel}`)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {data.cases.length > 0 && (
        <div className="print:hidden">
          <Pagination
            info={pageInfo}
            onPage={setPage}
            summary={showing ? t('reports.casesShowing', showing) : undefined}
          />
        </div>
      )}
    </section>
  );
}
