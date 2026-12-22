import { useTranslation } from 'react-i18next';
import { Link, Navigate } from 'react-router';
import { can, CASE_READERS, homeFor } from '@/features/staff/permissions';
import { useMe } from '@/api/auth';
import { REPORT_KINDS, useAllCategories } from '@/api/complaints';
import {
  CHANNELS,
  useAdminWorkUnits,
  useDashboard,
  useStaffComplaints,
  type StaffComplaintListItem,
} from '@/api/staff';
import { ResultBar } from '@/components/staff/Pagination';
import { PageToolbar, useFilterChips, type ToolbarFilter } from '@/features/lists/PageToolbar';
import { useListParams } from '@/features/lists/useListParams';
import { ChannelShare, MeterList, MonthlyTrend, StatTile } from '@/components/staff/charts';
import { Icon } from '@/components/staff/Icon';
import { Tag } from '@/components/staff/controls';
import { QueryError } from '@/components/staff/QueryError';
import { ratingKey } from '@/features/tracking/FeedbackForm';
import { formatCalendarDate, formatNumber, formatTime, localized } from '@/lib/format';

const FILTERS = ['from', 'to', 'kind', 'workUnitId', 'tipTypeId', 'channel'] as const;

/** How many overdue cases the dashboard lists before "View all". */
const ATTENTION_SHOWN = 5;

const card = 'bg-surface border-line-soft rounded-[var(--radius-card)] border p-4 sm:p-5';

/** "December" from "2026-12". */
function monthName(month: string | undefined, language: string): string {
  if (!month) return '';
  const [year, m] = month.split('-').map(Number);
  return new Intl.DateTimeFormat(language === 'en' ? 'en-GB' : language, {
    month: 'long',
    timeZone: 'UTC',
  }).format(new Date(Date.UTC(year, m - 1, 1)));
}

type AttentionReason = 'appeal' | 'escalated' | 'overdue' | 'soon';

/**
 * Cases needing attention, most urgent first: appeals waiting for an answer, then overdue cases,
 * then those due within the week. A case is listed once.
 */
function NeedsAttention() {
  const { t, i18n } = useTranslation();
  const appeals = useStaffComplaints({ status: 'APPEALED' });
  const overdue = useStaffComplaints({ due: 'overdue' });
  const soon = useStaffComplaints({ due: 'soon' });
  const queries = [appeals, overdue, soon];
  const seen = new Set<string>();
  const items: { complaint: StaffComplaintListItem; reason: AttentionReason }[] = [];
  const add = (
    list: StaffComplaintListItem[] | undefined,
    reason: (c: StaffComplaintListItem) => AttentionReason,
  ) => {
    for (const complaint of list ?? []) {
      if (seen.has(complaint.id)) continue;
      seen.add(complaint.id);
      items.push({ complaint, reason: reason(complaint) });
    }
  };
  add(appeals.data?.items, () => 'appeal');
  add(overdue.data?.items, (c) => (c.escalatedAt ? 'escalated' : 'overdue'));
  add(soon.data?.items, () => 'soon');
  const shown = items.slice(0, ATTENTION_SHOWN);
  const failed = queries.find((query) => query.isError) ?? null;
  const ready = queries.every((query) => query.data);
  const tags: Record<AttentionReason, { tone: 'danger' | 'warning'; label: string }> = {
    appeal: { tone: 'warning', label: t('dashboard.appealTag') },
    escalated: { tone: 'danger', label: t('complaints.escalated') },
    overdue: { tone: 'danger', label: t('priority.overdue') },
    soon: { tone: 'warning', label: t('dashboard.dueSoonTag') },
  };
  return (
    <section aria-labelledby="needs-attention" className={card}>
      <div className="mb-3 flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 id="needs-attention" className="text-lg font-bold">
            {t('dashboard.attentionTitle')}
          </h2>
          <p className="text-ink-muted text-sm">{t('dashboard.attentionLead')}</p>
        </div>
        <Link
          to="/complaints"
          className="border-line hover:border-brand !text-ink inline-flex min-h-10 items-center gap-2 rounded-[var(--radius-control)] border px-3 text-sm font-semibold !no-underline"
        >
          {t('dashboard.viewQueue')}
          <Icon name="arrowRight" className="size-4" />
        </Link>
      </div>
      {queries.some((query) => query.isPending) && !failed && <p>{t('common.loading')}</p>}
      {failed && <QueryError error={failed.error} onRetry={() => void failed.refetch()} />}
      {ready &&
        (shown.length === 0 ? (
          <p className="text-ink-muted">{t('dashboard.attentionNone')}</p>
        ) : (
          <ul className="border-line-soft border-t">
            {shown.map(({ complaint, reason }) => (
              <li key={complaint.id} className="border-line-soft border-b">
                <Link
                  to={`/complaints/${complaint.id}`}
                  className="hover:bg-surface-muted !text-ink flex flex-wrap items-center gap-x-4 gap-y-1 px-1 py-3 !no-underline"
                >
                  <span className="text-brand font-bold whitespace-nowrap">
                    {complaint.referenceNumber}
                  </span>
                  <span className="min-w-0 flex-1 truncate font-semibold" title={complaint.summary}>
                    {complaint.summary}
                  </span>
                  {(complaint.responsibleUnit ?? complaint.workUnit) && (
                    <span className="text-ink-muted text-sm">
                      {localized(
                        (complaint.responsibleUnit ?? complaint.workUnit)!.name,
                        i18n.language,
                      )}
                    </span>
                  )}
                  <Tag tone={tags[reason].tone}>{tags[reason].label}</Tag>
                  <Icon name="arrowRight" className="text-ink-muted size-4" />
                </Link>
              </li>
            ))}
          </ul>
        ))}
    </section>
  );
}

export function DashboardPage() {
  const { t, i18n } = useTranslation();
  const me = useMe();
  const user = me.data?.user;
  const role = user?.role;
  // Executives see figures only; links into the complaints list would lead them to "no access".
  const canOpenCases = role !== undefined && CASE_READERS.includes(role);
  const caseLink = (to: string | undefined) => (canOpenCases ? to : undefined);
  const list = useListParams(FILTERS);
  const dashboard = useDashboard(
    Object.fromEntries(FILTERS.map((key) => [key, list.filter(key)])),
    user !== undefined && can(user, 'VIEW_DASHBOARD'),
  );
  const categories = useAllCategories();
  const workUnits = useAdminWorkUnits();
  const toolbarFilters: ToolbarFilter[] = [
    {
      kind: 'date',
      id: 'dashboard-from',
      label: t('dashboard.from'),
      value: list.filter('from'),
      onChange: (from) => list.update({ from }),
    },
    {
      kind: 'date',
      id: 'dashboard-to',
      label: t('dashboard.to'),
      value: list.filter('to'),
      onChange: (to) => list.update({ to }),
    },
    {
      kind: 'select',
      id: 'tipTypeId',
      label: t('complaints.tipType'),
      allLabel: t('complaints.all'),
      value: list.filter('tipTypeId'),
      onChange: (tipTypeId) => list.update({ tipTypeId }),
      options: (categories.data ?? []).map((category) => ({
        value: category.id,
        label: localized(category.name, i18n.language),
      })),
    },
    {
      kind: 'select',
      id: 'workUnitId',
      label: t('complaints.workUnit'),
      allLabel: t('complaints.all'),
      value: list.filter('workUnitId'),
      onChange: (workUnitId) => list.update({ workUnitId }),
      options: (workUnits.data ?? []).map((unit) => ({
        value: unit.id,
        label: localized(unit.name, i18n.language),
      })),
    },
    {
      kind: 'select',
      id: 'kind',
      label: t('complaints.kind'),
      allLabel: t('complaints.all'),
      value: list.filter('kind'),
      onChange: (kind) => list.update({ kind }),
      options: REPORT_KINDS.map((k) => ({ value: k, label: t(`kinds.${k}`) })),
    },
    {
      kind: 'select',
      id: 'channel',
      label: t('complaints.channel'),
      allLabel: t('complaints.all'),
      value: list.filter('channel'),
      onChange: (channel) => list.update({ channel }),
      options: CHANNELS.map((c) => ({ value: c, label: t(`channels.${c}`) })),
    },
  ];
  const chips = useFilterChips(toolbarFilters);
  const from = list.filter('from');
  const to = list.filter('to');
  const period =
    from && to
      ? t('dashboard.periodBetween', {
          from: formatCalendarDate(from, i18n.language),
          to: formatCalendarDate(to, i18n.language),
        })
      : from
        ? t('dashboard.periodFrom', { from: formatCalendarDate(from, i18n.language) })
        : to
          ? t('dashboard.periodTo', { to: formatCalendarDate(to, i18n.language) })
          : t('dashboard.periodAll');
  const totals = dashboard.data?.totals;
  const sla = dashboard.data?.sla;
  // Without the dashboard (investigators, by default), home is the complaints list.
  if (user && !can(user, 'VIEW_DASHBOARD')) return <Navigate to={homeFor(user)} replace />;

  return (
    <>
      {/* Heading as in the design: a section label, the title, and the period the figures cover. */}
      <div className="border-rule -mx-5 mb-6 flex flex-wrap items-end justify-between gap-4 border-b px-5 pb-4 sm:-mx-6 sm:px-6">
        <div className="min-w-0">
          <p className="text-brand text-xs font-bold tracking-[0.12em] uppercase">
            {t('dashboard.eyebrow')}
          </p>
          <h1 className="mt-1 text-3xl leading-tight font-bold">{t('dashboard.overviewTitle')}</h1>
          <p className="text-ink-muted mt-1">
            {t('dashboard.overviewLead')}
            {dashboard.data &&
              ` ${t('dashboard.asOf', { time: formatTime(dashboard.data.generatedAt, i18n.language) })}`}
          </p>
        </div>
        <p className="border-line bg-surface inline-flex min-h-10 items-center gap-2 rounded-[var(--radius-control)] border px-3 text-sm font-semibold">
          <Icon name="calendar" className="size-4" />
          {period}
        </p>
      </div>

      <PageToolbar filters={toolbarFilters} />
      {chips.length > 0 && (
        <ResultBar
          summary={t('dashboard.filtered')}
          onClear={list.clear}
          clearLabel={t('lists.clearFilters')}
          chips={chips}
        />
      )}

      {dashboard.isPending && <p>{t('common.loading')}</p>}
      {dashboard.isError && (
        <QueryError error={dashboard.error} onRetry={() => void dashboard.refetch()} />
      )}

      {dashboard.data && totals && sla && (
        <div className="space-y-6">
          {/* The key figures in one row, overdue in red. */}
          <div className="grid grid-cols-2 gap-4 md:grid-cols-3 xl:grid-cols-5">
            <StatTile
              label={t('dashboard.totalReceived')}
              value={totals.all}
              note={
                dashboard.data.byChannel
                  .map(
                    (row) =>
                      `${formatNumber(row.count, i18n.language)} ${t(`channels.${row.channel}`)}`,
                  )
                  .join(' · ') || undefined
              }
            />
            <StatTile
              label={t('dashboard.openCases')}
              value={totals.open}
              note={t('dashboard.dueSoonNote', { count: totals.dueSoon })}
            />
            <StatTile
              label={t('dashboard.closedCases')}
              value={totals.closed}
              note={
                totals.all > 0
                  ? t('dashboard.closedShare', {
                      percent: Math.round((totals.closed / totals.all) * 100),
                    })
                  : undefined
              }
            />
            <StatTile
              label={t('dashboard.overdueCases')}
              value={totals.overdue}
              note={t('dashboard.overdueShare', { overdue: totals.overdue, count: totals.open })}
              tone="danger"
            />
            <StatTile
              label={t('dashboard.slaCompliance')}
              value={sla.compliance ?? 0}
              display={sla.compliance === null ? '—' : `${sla.compliance}%`}
              note={
                sla.compliance === null
                  ? t('dashboard.slaNone')
                  : t('dashboard.slaNote', { met: sla.met, count: sla.met + sla.missed })
              }
            />
          </div>

          <div className="grid gap-4 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
            <MonthlyTrend
              title={t('dashboard.monthlyTitle')}
              lead={t('dashboard.monthlyLead', {
                month: monthName(dashboard.data.perMonth.at(-1)?.month, i18n.language),
              })}
              data={dashboard.data.perMonth}
            />
            <ChannelShare
              title={t('dashboard.channelTitle')}
              lead={period}
              rows={dashboard.data.byChannel.map((row) => ({
                key: row.channel,
                label: t(`channels.${row.channel}`),
                count: row.count,
              }))}
              footer={
                <>
                  <p>{t('dashboard.channelFooter')}</p>
                  {totals.all > 0 && (
                    <p className="mt-1">
                      {t('dashboard.anonymousShare', {
                        count: totals.anonymous,
                        percent: Math.round((totals.anonymous / totals.all) * 100),
                      })}
                    </p>
                  )}
                </>
              }
            />
          </div>

          {canOpenCases && <NeedsAttention />}

          <h2 className="pt-2 text-lg font-bold">{t('dashboard.moreFigures')}</h2>

          <div className="grid gap-4 lg:grid-cols-2">
            <MeterList
              title={t('dashboard.byPriority')}
              emptyLabel={t('dashboard.none')}
              rows={dashboard.data.byPriority.map((row) => ({
                key: row.priority ?? 'none',
                label: row.priority ? t(`priority.${row.priority}`) : t('dashboard.notRegistered'),
                count: row.count,
                to: caseLink(
                  row.priority
                    ? `/complaints?priority=${row.priority}`
                    : '/complaints?status=SUBMITTED',
                ),
              }))}
            />
            <MeterList
              title={t('dashboard.byStatus')}
              emptyLabel={t('dashboard.none')}
              rows={dashboard.data.byStatus.map((row) => ({
                key: row.status,
                label: t(`status.${row.status}`),
                count: row.count,
                to: caseLink(`/complaints?status=${row.status}`),
              }))}
            />
            <MeterList
              title={t('dashboard.byTipType')}
              emptyLabel={t('dashboard.none')}
              rows={dashboard.data.byTipType.map((row) => ({
                key: row.categoryId ?? 'other',
                label: row.name ? localized(row.name, i18n.language) : t('dashboard.otherOnly'),
                count: row.count,
                to: caseLink(
                  row.categoryId ? `/complaints?tipTypeId=${row.categoryId}` : undefined,
                ),
              }))}
            />
            <MeterList
              title={t('dashboard.byWorkUnit')}
              emptyLabel={t('dashboard.none')}
              rows={dashboard.data.byWorkUnit.map((row) => ({
                key: row.workUnitId,
                label: localized(row.name, i18n.language),
                count: row.count,
                to: caseLink(`/complaints?workUnitId=${row.workUnitId}`),
              }))}
            />
            <MeterList
              title={t('dashboard.byKind')}
              emptyLabel={t('dashboard.none')}
              rows={dashboard.data.byKind.map((row) => ({
                key: row.kind,
                label: t(`kindsPlural.${row.kind}`),
                count: row.count,
                to: caseLink(`/complaints?kind=${row.kind}`),
              }))}
            />
            <MeterList
              title={t('dashboard.byChannel')}
              emptyLabel={t('dashboard.none')}
              rows={dashboard.data.byChannel.map((row) => ({
                key: row.channel,
                label: t(`channels.${row.channel}`),
                count: row.count,
                to: caseLink(`/complaints?channel=${row.channel}`),
              }))}
            />
            <MeterList
              title={
                dashboard.data.satisfaction.average === null
                  ? t('dashboard.satisfaction')
                  : t('dashboard.satisfactionAverage', {
                      average: formatNumber(dashboard.data.satisfaction.average, i18n.language),
                      count: dashboard.data.satisfaction.count,
                    })
              }
              emptyLabel={t('dashboard.noRatings')}
              rows={
                dashboard.data.satisfaction.count === 0
                  ? []
                  : [...dashboard.data.satisfaction.byRating].reverse().map((row) => ({
                      key: String(row.rating),
                      label: t(`feedback.ratings.${ratingKey(row.rating)}`),
                      count: row.count,
                    }))
              }
            />
          </div>
        </div>
      )}
    </>
  );
}
