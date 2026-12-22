import { useTranslation } from 'react-i18next';
import { Link, Navigate } from 'react-router';
import { can, CASE_READERS, homeFor } from '@/features/staff/permissions';
import { useMe } from '@/api/auth';
import { REPORT_KINDS, useAllCategories } from '@/api/complaints';
import { CHANNELS, useAdminWorkUnits, useDashboard, useStaffComplaints } from '@/api/staff';
import { ResultBar } from '@/components/staff/Pagination';
import { PageToolbar, useFilterChips, type ToolbarFilter } from '@/features/lists/PageToolbar';
import { useListParams } from '@/features/lists/useListParams';
import { DailyColumns, MeterList, StatTile } from '@/components/staff/charts';
import { PageHeader, Tag } from '@/components/staff/controls';
import { QueryError } from '@/components/staff/QueryError';
import { ratingKey } from '@/features/tracking/FeedbackForm';
import { formatNumber, formatTime, localized } from '@/lib/format';

const FILTERS = ['from', 'to', 'kind', 'workUnitId', 'tipTypeId', 'channel'] as const;

/** How many overdue cases the dashboard lists before "View all". */
const ATTENTION_SHOWN = 5;

/** The open cases past their target date, most urgent first, with a way to the full list. */
function NeedsAttention() {
  const { t, i18n } = useTranslation();
  const appeals = useStaffComplaints({ status: 'APPEALED' });
  const overdue = useStaffComplaints({ due: 'overdue' });
  const appealItems = appeals.data?.items ?? [];
  // Appeals first: the complainant is waiting for an answer. A case is listed once.
  const items = [
    ...appealItems.map((complaint) => ({ complaint, appeal: true })),
    ...(overdue.data?.items ?? [])
      .filter((complaint) => !appealItems.some((item) => item.id === complaint.id))
      .map((complaint) => ({ complaint, appeal: false })),
  ].slice(0, ATTENTION_SHOWN);
  const failed = appeals.isError ? appeals : overdue.isError ? overdue : null;
  const ready = appeals.data && overdue.data;
  return (
    <section
      aria-labelledby="needs-attention"
      className="bg-surface border-line-soft rounded-[var(--radius-card)] border p-4 sm:p-5"
    >
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 id="needs-attention" className="text-lg font-bold">
            {t('dashboard.attentionTitle')}
          </h2>
          <p className="text-ink-muted text-sm">{t('dashboard.attentionLead')}</p>
        </div>
        <span className="flex flex-wrap gap-x-4">
          {appeals.data && appeals.data.total > 0 && (
            <Link to="/app/complaints?status=APPEALED" className="text-base font-semibold">
              {t('dashboard.appealsAll', { count: appeals.data.total })}
            </Link>
          )}
          {overdue.data && overdue.data.total > 0 && (
            <Link to="/app/complaints?due=overdue" className="text-base font-semibold">
              {t('dashboard.attentionAll', { count: overdue.data.total })}
            </Link>
          )}
        </span>
      </div>
      {(appeals.isPending || overdue.isPending) && !failed && <p>{t('common.loading')}</p>}
      {failed && <QueryError error={failed.error} onRetry={() => void failed.refetch()} />}
      {ready &&
        (items.length === 0 ? (
          <p className="text-ink-muted">{t('dashboard.attentionNone')}</p>
        ) : (
          <ul className="border-line-soft border-t">
            {items.map(({ complaint, appeal }) => (
              <li
                key={complaint.id}
                className="border-line-soft flex flex-wrap items-center gap-x-4 gap-y-1 border-b py-2.5"
              >
                <Link
                  to={`/app/complaints/${complaint.id}`}
                  className="font-bold whitespace-nowrap"
                >
                  {complaint.referenceNumber}
                </Link>
                <span className="min-w-0 flex-1 truncate" title={complaint.summary}>
                  {complaint.summary}
                </span>
                {complaint.workUnit && (
                  <span className="text-ink-muted text-sm">
                    {localized(complaint.workUnit.name, i18n.language)}
                  </span>
                )}
                <span className="flex gap-1">
                  {appeal && <Tag tone="warning">{t('dashboard.appealTag')}</Tag>}
                  {complaint.overdue && <Tag tone="danger">{t('priority.overdue')}</Tag>}
                  {complaint.escalatedAt && <Tag tone="danger">{t('complaints.escalated')}</Tag>}
                </span>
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
  const firstName = me.data?.user.fullName.split(/\s+/)[0] ?? '';
  // Without the dashboard (investigators, by default), home is the complaints list.
  if (user && !can(user, 'VIEW_DASHBOARD')) return <Navigate to={homeFor(user)} replace />;

  return (
    <>
      <PageHeader
        title={t('dashboard.title')}
        description={
          dashboard.data
            ? t('dashboard.updatedAt', {
                name: firstName,
                time: formatTime(dashboard.data.generatedAt, i18n.language),
              })
            : undefined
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

      {dashboard.data && (
        <div className="space-y-6">
          {/* The key figures in one row, the ones needing action in red. */}
          <div className="grid grid-cols-2 gap-4 md:grid-cols-4">
            <StatTile
              label={t('dashboard.all')}
              value={dashboard.data.totals.all}
              note={t('dashboard.receivedNote', {
                today: formatNumber(dashboard.data.totals.receivedToday, i18n.language),
                week: formatNumber(dashboard.data.totals.receivedLast7Days, i18n.language),
              })}
            />
            <StatTile
              label={t('dashboard.open')}
              value={dashboard.data.totals.open}
              note={t('dashboard.ofTotal', { count: dashboard.data.totals.all })}
            />
            <StatTile
              label={t('dashboard.overdue')}
              value={dashboard.data.totals.overdue}
              note={t('dashboard.overdueNote')}
              tone="danger"
            />
            <StatTile
              label={t('dashboard.escalated')}
              value={dashboard.data.totals.escalated}
              note={t('dashboard.escalatedNote')}
              tone="danger"
            />
            <StatTile
              label={t('dashboard.appealed')}
              value={dashboard.data.totals.appealed}
              note={t('dashboard.appealedNote')}
              tone="danger"
            />
            <StatTile
              label={t('dashboard.closed')}
              value={dashboard.data.totals.closed}
              note={t('dashboard.closedNote')}
            />
            <StatTile
              label={t('dashboard.anonymous')}
              value={dashboard.data.totals.anonymous}
              note={
                dashboard.data.totals.all > 0
                  ? t('dashboard.percentOfAll', {
                      percent: Math.round(
                        (dashboard.data.totals.anonymous / dashboard.data.totals.all) * 100,
                      ),
                    })
                  : undefined
              }
            />
          </div>

          {canOpenCases && <NeedsAttention />}

          <DailyColumns title={t('dashboard.trendTitle')} data={dashboard.data.receivedPerDay} />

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
                    ? `/app/complaints?priority=${row.priority}`
                    : '/app/complaints?status=SUBMITTED',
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
                to: caseLink(`/app/complaints?status=${row.status}`),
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
                  row.categoryId ? `/app/complaints?tipTypeId=${row.categoryId}` : undefined,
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
                to: caseLink(`/app/complaints?workUnitId=${row.workUnitId}`),
              }))}
            />
            <MeterList
              title={t('dashboard.byKind')}
              emptyLabel={t('dashboard.none')}
              rows={dashboard.data.byKind.map((row) => ({
                key: row.kind,
                label: t(`kindsPlural.${row.kind}`),
                count: row.count,
                to: caseLink(`/app/complaints?kind=${row.kind}`),
              }))}
            />
            <MeterList
              title={t('dashboard.byChannel')}
              emptyLabel={t('dashboard.none')}
              rows={dashboard.data.byChannel.map((row) => ({
                key: row.channel,
                label: t(`channels.${row.channel}`),
                count: row.count,
                to: caseLink(`/app/complaints?channel=${row.channel}`),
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
