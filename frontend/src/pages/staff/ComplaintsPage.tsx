import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import { COMPLAINT_STATUSES, useCategories } from '@/api/complaints';
import {
  CHANNELS,
  useAdminWorkUnits,
  useStaffComplaints,
  type StaffComplaintListItem,
} from '@/api/staff';
import {
  FilterSelect,
  PageHeader,
  SearchInput,
  SmallButton,
  Tag,
  tableClass,
  tdClass,
  thClass,
  type Option,
  rowClass,
} from '@/components/staff/controls';
import { Pagination, ResultBar, useShowing } from '@/components/staff/Pagination';
import { QueryError } from '@/components/staff/QueryError';
import { StatusTag } from '@/components/ui/StatusTag';
import { useListParams } from '@/features/lists/useListParams';
import { formatDateTime, localized } from '@/lib/format';

const FILTERS = ['status', 'tipTypeId', 'workUnitId', 'channel'] as const;

/** The kinds of wrongdoing the report names. */
function TypeLine({ complaint }: { complaint: StaffComplaintListItem }) {
  const { i18n } = useTranslation();
  const types = [
    ...complaint.tipTypes.map((type) => localized(type.name, i18n.language)),
    ...(complaint.otherTipType ? [complaint.otherTipType] : []),
  ];
  return <span className="text-ink-muted block text-sm break-words">{types.join(', ')}</span>;
}

function Flags({ complaint }: { complaint: StaffComplaintListItem }) {
  const { t } = useTranslation();
  const sensitive = complaint.tipTypes.some((type) => type.isSensitive);
  if (!sensitive && !complaint.isAnonymous) return null;
  return (
    <span className="mt-1 flex flex-wrap gap-1">
      {sensitive && <Tag tone="danger">{t('complaints.sensitive')}</Tag>}
      {complaint.isAnonymous && <Tag>{t('complaints.anonymous')}</Tag>}
    </span>
  );
}

export function ComplaintsPage() {
  const { t, i18n } = useTranslation();
  const list = useListParams(FILTERS);
  const { filter, update } = list;
  const complaints = useStaffComplaints({
    q: list.q,
    page: list.page,
    ...Object.fromEntries(FILTERS.map((key) => [key, filter(key)])),
  });
  const categories = useCategories();
  const workUnits = useAdminWorkUnits();
  const showing = useShowing(complaints.data);

  const tipTypeOptions: Option[] = (categories.data ?? []).map((category) => ({
    value: category.id,
    label: localized(category.name, i18n.language),
  }));
  const workUnitOptions: Option[] = (workUnits.data ?? []).map((unit) => ({
    value: unit.id,
    label: localized(unit.name, i18n.language),
  }));
  const data = complaints.data;

  return (
    <>
      <PageHeader title={t('complaints.title')} description={t('complaints.lead')} />

      <search>
        <form
          onSubmit={list.onSearch}
          className="bg-surface-muted border-line-soft mb-6 grid gap-3 rounded-[var(--radius-control)] border p-4 sm:grid-cols-2 lg:grid-cols-[minmax(0,2fr)_repeat(4,minmax(0,1fr))]"
        >
          <div className="flex items-end gap-2 sm:col-span-2 lg:col-span-1">
            <div className="min-w-0 flex-1">
              <SearchInput
                label={t('complaints.search')}
                placeholder={t('complaints.searchPlaceholder')}
                value={list.search}
                onChange={list.setSearch}
              />
            </div>
            <SmallButton type="submit" variant="primary">
              {t('lists.searchButton')}
            </SmallButton>
          </div>
          <FilterSelect
            label={t('complaints.status')}
            allLabel={t('complaints.all')}
            value={filter('status')}
            onChange={(status) => update({ status })}
            options={COMPLAINT_STATUSES.map((s) => ({ value: s, label: t(`status.${s}`) }))}
          />
          <FilterSelect
            label={t('complaints.tipType')}
            allLabel={t('complaints.all')}
            value={filter('tipTypeId')}
            onChange={(tipTypeId) => update({ tipTypeId })}
            options={tipTypeOptions}
          />
          <FilterSelect
            label={t('complaints.workUnit')}
            allLabel={t('complaints.all')}
            value={filter('workUnitId')}
            onChange={(workUnitId) => update({ workUnitId })}
            options={workUnitOptions}
          />
          <FilterSelect
            label={t('complaints.channel')}
            allLabel={t('complaints.all')}
            value={filter('channel')}
            onChange={(channel) => update({ channel })}
            options={CHANNELS.map((c) => ({ value: c, label: t(`channels.${c}`) }))}
          />
        </form>
      </search>

      <ResultBar
        summary={
          showing
            ? showing.count === 0
              ? t('complaints.noneFound')
              : t('complaints.showing', showing)
            : complaints.isPending
              ? t('common.loading')
              : ''
        }
        onClear={list.hasFilters ? list.clear : undefined}
      />

      {complaints.isError && (
        <QueryError error={complaints.error} onRetry={() => void complaints.refetch()} />
      )}

      {data && data.items.length > 0 && (
        <div className={complaints.isPlaceholderData ? 'opacity-60' : ''}>
          {/* Phones: one block per complaint */}
          <ul className="border-line-soft border-t md:hidden">
            {data.items.map((complaint) => (
              <li key={complaint.id} className="border-line-soft border-b py-3">
                <Link to={`/app/complaints/${complaint.id}`} className="font-bold">
                  {complaint.referenceNumber}
                </Link>
                <p className="mt-0.5 break-words">{complaint.summary}</p>
                <TypeLine complaint={complaint} />
                <div className="mt-2 flex flex-wrap items-center gap-2 text-sm">
                  <StatusTag status={complaint.status} />
                  <span>{complaint.lastActorName ?? '—'}</span>
                  <span>{localized(complaint.workUnit.name, i18n.language)}</span>
                  <span className="text-ink-muted">
                    {formatDateTime(complaint.receivedAt, i18n.language)}
                  </span>
                </div>
                <Flags complaint={complaint} />
              </li>
            ))}
          </ul>

          {/* Wider screens: a table */}
          <table className={`${tableClass} hidden md:table`}>
            <thead>
              <tr>
                <th className={thClass}>{t('complaints.reference')}</th>
                <th className={thClass}>{t('complaints.subject')}</th>
                <th className={thClass}>{t('complaints.status')}</th>
                <th className={thClass}>{t('complaints.lastHit')}</th>
                <th className={thClass}>{t('complaints.workUnit')}</th>
                <th className={thClass}>{t('complaints.channel')}</th>
                <th className={thClass}>{t('complaints.received')}</th>
              </tr>
            </thead>
            <tbody>
              {data.items.map((complaint) => (
                <tr key={complaint.id} className={rowClass}>
                  <td className={`${tdClass} whitespace-nowrap`}>
                    <Link to={`/app/complaints/${complaint.id}`} className="font-bold">
                      {complaint.referenceNumber}
                    </Link>
                  </td>
                  <td className={tdClass}>
                    <span className="block break-words">{complaint.summary}</span>
                    <TypeLine complaint={complaint} />
                    <Flags complaint={complaint} />
                  </td>
                  <td className={tdClass}>
                    <StatusTag status={complaint.status} />
                  </td>
                  <td className={`${tdClass} text-sm`}>{complaint.lastActorName ?? '—'}</td>
                  <td className={tdClass}>{localized(complaint.workUnit.name, i18n.language)}</td>
                  <td className={tdClass}>{t(`channels.${complaint.channel}`)}</td>
                  <td className={`${tdClass} text-sm whitespace-nowrap`}>
                    {formatDateTime(complaint.receivedAt, i18n.language)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>

          <Pagination info={data} onPage={list.setPage} />
        </div>
      )}
    </>
  );
}
