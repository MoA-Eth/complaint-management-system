import { useTranslation } from 'react-i18next';
import { Link, Navigate } from 'react-router';
import { DASHBOARD_ROLES, homeFor } from '@/features/staff/permissions';
import { useMe } from '@/api/auth';
import { useDashboard } from '@/api/staff';
import { DailyColumns, HeroFigure, MeterList, StatTile } from '@/components/staff/charts';
import { PageHeader } from '@/components/staff/controls';
import { QueryError } from '@/components/staff/QueryError';
import { formatTime, localized } from '@/lib/format';

export function DashboardPage() {
  const { t, i18n } = useTranslation();
  const me = useMe();
  const role = me.data?.user.role;
  const dashboard = useDashboard(role !== undefined && DASHBOARD_ROLES.includes(role));
  const firstName = me.data?.user.fullName.split(/\s+/)[0] ?? '';
  // Investigators have no dashboard: their home is their own cases.
  if (role && !DASHBOARD_ROLES.includes(role)) return <Navigate to={homeFor(role)} replace />;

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

      {dashboard.isPending && <p>{t('common.loading')}</p>}
      {dashboard.isError && (
        <QueryError error={dashboard.error} onRetry={() => void dashboard.refetch()} />
      )}

      {dashboard.data && (
        <div className="space-y-6">
          <div className="grid gap-4 lg:grid-cols-[minmax(0,20rem)_1fr]">
            <HeroFigure label={t('dashboard.open')} value={dashboard.data.totals.open}>
              <Link to="/app/complaints">{t('dashboard.openLink')}</Link>
            </HeroFigure>
            <div className="grid grid-cols-2 gap-4 xl:grid-cols-4">
              <StatTile label={t('dashboard.today')} value={dashboard.data.totals.receivedToday} />
              <StatTile
                label={t('dashboard.last7')}
                value={dashboard.data.totals.receivedLast7Days}
              />
              <StatTile label={t('dashboard.all')} value={dashboard.data.totals.all} />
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
              title={t('dashboard.byStatus')}
              emptyLabel={t('dashboard.none')}
              rows={dashboard.data.byStatus.map((row) => ({
                key: row.status,
                label: t(`status.${row.status}`),
                count: row.count,
                to: `/app/complaints?status=${row.status}`,
              }))}
            />
            <MeterList
              title={t('dashboard.byTipType')}
              emptyLabel={t('dashboard.none')}
              rows={dashboard.data.byTipType.map((row) => ({
                key: row.categoryId ?? 'other',
                label: row.name ? localized(row.name, i18n.language) : t('dashboard.otherOnly'),
                count: row.count,
                to: row.categoryId ? `/app/complaints?tipTypeId=${row.categoryId}` : undefined,
              }))}
            />
            <MeterList
              title={t('dashboard.byWorkUnit')}
              emptyLabel={t('dashboard.none')}
              rows={dashboard.data.byWorkUnit.map((row) => ({
                key: row.workUnitId,
                label: localized(row.name, i18n.language),
                count: row.count,
                to: `/app/complaints?workUnitId=${row.workUnitId}`,
              }))}
            />
            <MeterList
              title={t('dashboard.byChannel')}
              emptyLabel={t('dashboard.none')}
              rows={dashboard.data.byChannel.map((row) => ({
                key: row.channel,
                label: t(`channels.${row.channel}`),
                count: row.count,
                to: `/app/complaints?channel=${row.channel}`,
              }))}
            />
          </div>
        </div>
      )}
    </>
  );
}
