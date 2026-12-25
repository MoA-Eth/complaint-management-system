import { useTranslation } from 'react-i18next';
import { Link, Navigate } from 'react-router';
import { can, CASE_READERS, homeFor } from '@/features/staff/permissions';
import { useMe } from '@/api/auth';
import { useAllCategories } from '@/api/complaints';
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
import { PageHeader, Tag } from '@/components/staff/controls';
import { QueryError } from '@/components/staff/QueryError';
import {
  formatCalendarDate,
  formatDateTime,
  formatNumber,
  formatTime,
  localized,
} from '@/lib/format';

const FILTERS = ['from', 'to', 'workUnitId', 'tipTypeId', 'channel'] as const;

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
  const appeals = useStaffComplaints({ flag: 'appeal' });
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

/** Tips nobody has taken up yet, newest first: the dashboard's first job is to see what came in. */
function NewTips() {
  const { t, i18n } = useTranslation();
  const query = useStaffComplaints({ status: 'SUBMITTED' }, ATTENTION_SHOWN);
  const total = query.data?.total ?? 0;
  return (
    <section aria-labelledby="new-tips" className={card}>
      <div className="mb-3 flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 id="new-tips" className="text-lg font-bold">
            {t('dashboard.newTipsTitle')}
            {query.data && (
              <span className="bg-brand ms-2 inline-flex min-w-7 justify-center rounded-full px-2 align-middle text-sm text-white">
                {formatNumber(total, i18n.language)}
              </span>
            )}
          </h2>
          <p className="text-ink-muted text-sm">{t('dashboard.newTipsLead')}</p>
        </div>
        {total > 0 && (
          <Link
            to="/complaints?status=SUBMITTED"
            className="border-line hover:border-brand !text-ink inline-flex min-h-10 items-center gap-2 rounded-[var(--radius-control)] border px-3 text-sm font-semibold !no-underline"
          >
            {t('dashboard.newTipsAll', { count: total })}
            <Icon name="arrowRight" className="size-4" />
          </Link>
        )}
      </div>
      {query.isPending && <p>{t('common.loading')}</p>}
      {query.isError && <QueryError error={query.error} onRetry={() => void query.refetch()} />}
      {query.data &&
        (query.data.items.length === 0 ? (
          <p className="text-ink-muted">{t('dashboard.newTipsNone')}</p>
        ) : (
          <ul className="border-line-soft border-t">
            {query.data.items.map((complaint) => {
              const types = [
                ...complaint.tipTypes.map((type) => localized(type.name, i18n.language)),
                ...(complaint.otherTipType ? [complaint.otherTipType] : []),
              ];
              return (
                <li key={complaint.id} className="border-line-soft border-b">
                  <Link
                    to={`/complaints/${complaint.id}`}
                    className="hover:bg-surface-muted !text-ink flex flex-wrap items-center gap-x-4 gap-y-1 px-1 py-3 !no-underline"
                  >
                    <span className="text-brand font-bold whitespace-nowrap">
                      {complaint.referenceNumber}
                    </span>
                    <span
                      className="min-w-0 flex-1 truncate font-semibold"
                      title={complaint.summary}
                    >
                      {complaint.summary}
                    </span>
                    {types.length > 0 && (
                      <span className="text-ink-muted text-sm">{types.join(', ')}</span>
                    )}
                    {complaint.tipTypes.some((type) => type.isSensitive) && (
                      <Tag tone="danger">{t('complaints.sensitive')}</Tag>
                    )}
                    <span className="text-ink-muted text-sm whitespace-nowrap">
                      {t(`channels.${complaint.channel}`)} ·{' '}
                      {formatDateTime(complaint.receivedAt, i18n.language)}
                    </span>
                    <Icon name="arrowRight" className="text-ink-muted size-4" />
                  </Link>
                </li>
              );
            })}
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
  // Senior managers see figures only: the cases needing attention would lead them to "no access".
  const canOpenCases = role !== undefined && CASE_READERS.includes(role);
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
  // Without the dashboard (case officers, by default), home is the complaints list.
  if (user && !can(user, 'VIEW_DASHBOARD')) return <Navigate to={homeFor(user)} replace />;

  return (
    <>
      {/* Heading as in the design: a section label, the title, and the period the figures cover. */}
      <PageHeader
        eyebrow={t('pageGroups.operations')}
        title={t('dashboard.overviewTitle')}
        description={
          t('dashboard.overviewLead') +
          (dashboard.data
            ? ` ${t('dashboard.asOf', { time: formatTime(dashboard.data.generatedAt, i18n.language) })}`
            : '')
        }
        actions={
          <p className="border-line bg-surface inline-flex min-h-10 items-center gap-2 rounded-[var(--radius-control)] border px-3 text-sm font-semibold">
            <Icon name="calendar" className="size-4" />
            {period}
          </p>
        }
      />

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

      {dashboard.data && totals && (
        <div className="space-y-6">
          {/* The key figures in one row, overdue in red. */}
          <div className="grid grid-cols-2 gap-4 xl:grid-cols-4">
            <StatTile
              label={t('dashboard.totalReceived')}
              value={totals.all}
              icon="inbox"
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
              icon="clock"
              note={t('dashboard.dueSoonNote', { count: totals.dueSoon })}
            />
            <StatTile
              label={t('dashboard.closedCases')}
              value={totals.closed}
              icon="check"
              share={totals.all > 0 ? totals.closed / totals.all : undefined}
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
              icon="alert"
              share={totals.open > 0 ? totals.overdue / totals.open : undefined}
            />
          </div>

          {canOpenCases && <NewTips />}

          <div className="grid gap-4 lg:grid-cols-2">
            <MeterList
              title={t('dashboard.byCategoryTitle')}
              emptyLabel={t('dashboard.none')}
              rows={dashboard.data.byTipType.map((row) => ({
                key: row.categoryId ?? 'other',
                label: row.name ? localized(row.name, i18n.language) : t('submit.otherTipType'),
                count: row.count,
                to:
                  canOpenCases && row.categoryId
                    ? `/complaints?tipTypeId=${row.categoryId}`
                    : undefined,
              }))}
            />
            <MeterList
              title={t('dashboard.byPlaceTitle')}
              emptyLabel={t('dashboard.byPlaceNone')}
              rows={dashboard.data.byWorkUnit.map((row) => ({
                key: row.workUnitId,
                label: localized(row.name, i18n.language),
                count: row.count,
                to: canOpenCases ? `/complaints?workUnitId=${row.workUnitId}` : undefined,
              }))}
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
                totals.all > 0 ? (
                  <p>
                    {t('dashboard.channelTotal', {
                      total: formatNumber(totals.all, i18n.language),
                      anonymous: formatNumber(totals.anonymous, i18n.language),
                    })}
                  </p>
                ) : undefined
              }
            />
          </div>

          {canOpenCases && <NeedsAttention />}
        </div>
      )}
    </>
  );
}
