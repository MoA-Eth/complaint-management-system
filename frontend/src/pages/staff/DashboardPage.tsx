import { useTranslation } from 'react-i18next';
import { Link, Navigate } from 'react-router';
import { can, CASE_READERS, homeFor } from '@/features/staff/permissions';
import { useMe } from '@/api/auth';
import { REPORT_KINDS, useAllCategories } from '@/api/complaints';
import { CHANNELS, useAdminWorkUnits, useDashboard } from '@/api/staff';
import { ResultBar } from '@/components/staff/Pagination';
import { PageToolbar, useFilterChips, type ToolbarFilter } from '@/features/lists/PageToolbar';
import { useListParams } from '@/features/lists/useListParams';
import { DailyColumns, HeroFigure, MeterList, StatTile } from '@/components/staff/charts';
import { PageHeader } from '@/components/staff/controls';
import { QueryError } from '@/components/staff/QueryError';
import { ratingKey } from '@/features/tracking/FeedbackForm';
import { formatNumber, formatTime, localized } from '@/lib/format';

const FILTERS = ['from', 'to', 'kind', 'workUnitId', 'tipTypeId', 'channel'] as const;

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
          <div className="grid gap-4 lg:grid-cols-[minmax(0,20rem)_1fr]">
            <HeroFigure label={t('dashboard.open')} value={dashboard.data.totals.open}>
              <p className="text-ink-muted mt-2 text-sm">
                {t('dashboard.ofTotal', { count: dashboard.data.totals.all })}
              </p>
              {canOpenCases && (
                <Link to="/app/complaints" className="inline-flex min-h-6 items-center">
                  {t('dashboard.openLink')}
                </Link>
              )}
            </HeroFigure>
            <div className="grid grid-cols-2 gap-4 xl:grid-cols-3">
              <StatTile label={t('dashboard.today')} value={dashboard.data.totals.receivedToday} />
              <StatTile
                label={t('dashboard.last7')}
                value={dashboard.data.totals.receivedLast7Days}
              />
              <StatTile
                label={t('dashboard.overdue')}
                value={dashboard.data.totals.overdue}
                note={t('dashboard.overdueNote')}
              />
              <StatTile
                label={t('dashboard.escalated')}
                value={dashboard.data.totals.escalated}
                note={t('dashboard.escalatedNote')}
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
          </div>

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
