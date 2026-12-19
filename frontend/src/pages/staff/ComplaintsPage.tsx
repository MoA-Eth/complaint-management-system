import { useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useSearchParams } from 'react-router';
import { COMPLAINT_STATUSES, REGION_CODES, useCategories } from '@/api/complaints';
import {
  CHANNELS,
  COMPLAINTS_PAGE_SIZE,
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
} from '@/components/staff/controls';
import { QueryError } from '@/components/staff/QueryError';
import { StatusTag } from '@/components/ui/StatusTag';
import { formatDateTime, formatNumber, localized } from '@/lib/format';

const FILTERS = ['status', 'categoryId', 'region', 'channel'] as const;

function CategoryLine({ complaint }: { complaint: StaffComplaintListItem }) {
  const { i18n } = useTranslation();
  const { category } = complaint;
  const leaf = localized(category.name, i18n.language);
  return (
    <span className="text-ink-muted text-sm">
      {category.parent ? `${localized(category.parent.name, i18n.language)}: ${leaf}` : leaf}
    </span>
  );
}

function Flags({ complaint }: { complaint: StaffComplaintListItem }) {
  const { t } = useTranslation();
  if (!complaint.category.isSensitive && !complaint.isAnonymous) return null;
  return (
    <span className="mt-1 flex flex-wrap gap-1">
      {complaint.category.isSensitive && <Tag tone="danger">{t('complaints.sensitive')}</Tag>}
      {complaint.isAnonymous && <Tag>{t('complaints.anonymous')}</Tag>}
    </span>
  );
}

export function ComplaintsPage() {
  const { t, i18n } = useTranslation();
  const [params, setParams] = useSearchParams();
  const q = params.get('q') ?? '';
  const page = Math.max(1, Number(params.get('page')) || 1);
  const filters = Object.fromEntries(FILTERS.map((key) => [key, params.get(key) ?? '']));
  // What is typed in the search box. When the URL's search changes (Search, Clear, back button),
  // the box shows it again: React's "adjust state when a prop changes" pattern, without an effect.
  const [search, setSearch] = useState(q);
  const [shownQ, setShownQ] = useState(q);
  if (q !== shownQ) {
    setShownQ(q);
    setSearch(q);
  }

  const complaints = useStaffComplaints({ q, page, ...filters });
  const categories = useCategories();

  /** Changing any filter goes back to the first page. */
  const update = (changes: Record<string, string>) => {
    const next = new URLSearchParams(params);
    for (const [key, value] of Object.entries(changes)) {
      if (value) next.set(key, value);
      else next.delete(key);
    }
    if (!('page' in changes)) next.delete('page');
    setParams(next);
  };

  const onSearch = (event?: FormEvent) => {
    event?.preventDefault();
    update({ q: search.trim() });
  };

  const categoryOptions: Option[] = (categories.data ?? []).flatMap((category) => [
    { value: category.id, label: localized(category.name, i18n.language) },
    ...category.children.map((child) => ({
      value: child.id,
      label: ` ${localized(child.name, i18n.language)}`,
    })),
  ]);
  const hasFilters = Boolean(q) || FILTERS.some((key) => filters[key]);
  const data = complaints.data;
  const from = data ? (data.page - 1) * data.pageSize + 1 : 0;
  const to = data ? Math.min(data.total, data.page * data.pageSize) : 0;
  const lastPage = data ? Math.max(1, Math.ceil(data.total / COMPLAINTS_PAGE_SIZE)) : 1;

  return (
    <>
      <PageHeader title={t('complaints.title')} description={t('complaints.lead')} />

      <search>
        <form
          onSubmit={onSearch}
          className="bg-surface-muted mb-6 grid gap-3 p-4 sm:grid-cols-2 lg:grid-cols-[minmax(0,2fr)_repeat(4,minmax(0,1fr))]"
        >
          <div className="flex items-end gap-2 sm:col-span-2 lg:col-span-1">
            <div className="min-w-0 flex-1">
              <SearchInput
                label={t('complaints.search')}
                placeholder={t('complaints.searchPlaceholder')}
                value={search}
                onChange={setSearch}
              />
            </div>
            <SmallButton type="submit" variant="primary">
              {t('complaints.searchButton')}
            </SmallButton>
          </div>
          <FilterSelect
            label={t('complaints.status')}
            allLabel={t('complaints.all')}
            value={filters.status ?? ''}
            onChange={(status) => update({ status })}
            options={COMPLAINT_STATUSES.map((s) => ({ value: s, label: t(`status.${s}`) }))}
          />
          <FilterSelect
            label={t('complaints.category')}
            allLabel={t('complaints.all')}
            value={filters.categoryId ?? ''}
            onChange={(categoryId) => update({ categoryId })}
            options={categoryOptions}
          />
          <FilterSelect
            label={t('complaints.region')}
            allLabel={t('complaints.all')}
            value={filters.region ?? ''}
            onChange={(region) => update({ region })}
            options={REGION_CODES.map((r) => ({ value: r, label: t(`regions.${r}`) }))}
          />
          <FilterSelect
            label={t('complaints.channel')}
            allLabel={t('complaints.all')}
            value={filters.channel ?? ''}
            onChange={(channel) => update({ channel })}
            options={CHANNELS.map((c) => ({ value: c, label: t(`channels.${c}`) }))}
          />
        </form>
      </search>

      <div className="mb-3 flex flex-wrap items-center justify-between gap-2" aria-live="polite">
        <p className="text-base">
          {data
            ? data.total === 0
              ? t('complaints.noneFound')
              : t('complaints.showing', {
                  from: formatNumber(from, i18n.language),
                  to: formatNumber(to, i18n.language),
                  total: formatNumber(data.total, i18n.language),
                  count: data.total,
                })
            : complaints.isPending
              ? t('common.loading')
              : ''}
        </p>
        {hasFilters && (
          <SmallButton variant="quiet" onPress={() => setParams(new URLSearchParams())}>
            {t('complaints.clear')}
          </SmallButton>
        )}
      </div>

      {complaints.isError && (
        <QueryError error={complaints.error} onRetry={() => void complaints.refetch()} />
      )}

      {data && data.items.length > 0 && (
        <div className={complaints.isPlaceholderData ? 'opacity-60' : ''}>
          {/* Phones: one block per complaint */}
          <ul className="border-rule border-t md:hidden">
            {data.items.map((complaint) => (
              <li key={complaint.id} className="border-rule border-b py-3">
                <Link to={`/app/complaints/${complaint.id}`} className="font-bold">
                  {complaint.referenceNumber}
                </Link>
                <p className="mt-0.5 break-words">{complaint.subject}</p>
                <CategoryLine complaint={complaint} />
                <div className="mt-2 flex flex-wrap items-center gap-2 text-sm">
                  <StatusTag status={complaint.status} />
                  <span>{t(`regions.${complaint.region}`)}</span>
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
                <th className={thClass}>{t('complaints.region')}</th>
                <th className={thClass}>{t('complaints.channel')}</th>
                <th className={thClass}>{t('complaints.received')}</th>
              </tr>
            </thead>
            <tbody>
              {data.items.map((complaint) => (
                <tr key={complaint.id} className="hover:bg-surface-muted">
                  <td className={`${tdClass} whitespace-nowrap`}>
                    <Link to={`/app/complaints/${complaint.id}`} className="font-bold">
                      {complaint.referenceNumber}
                    </Link>
                  </td>
                  <td className={tdClass}>
                    <span className="block break-words">{complaint.subject}</span>
                    <CategoryLine complaint={complaint} />
                    <Flags complaint={complaint} />
                  </td>
                  <td className={tdClass}>
                    <StatusTag status={complaint.status} />
                  </td>
                  <td className={tdClass}>{t(`regions.${complaint.region}`)}</td>
                  <td className={tdClass}>{t(`channels.${complaint.channel}`)}</td>
                  <td className={`${tdClass} text-sm whitespace-nowrap`}>
                    {formatDateTime(complaint.receivedAt, i18n.language)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>

          {lastPage > 1 && (
            <nav
              aria-label={t('complaints.pagination')}
              className="mt-6 flex items-center justify-between gap-4"
            >
              <SmallButton
                icon="chevronLeft"
                isDisabled={page <= 1}
                onPress={() => update({ page: String(page - 1) })}
              >
                {t('complaints.previous')}
              </SmallButton>
              <span className="text-base">{t('complaints.pageOf', { page, pages: lastPage })}</span>
              <SmallButton
                isDisabled={page >= lastPage}
                onPress={() => update({ page: String(page + 1) })}
              >
                {t('complaints.next')}
              </SmallButton>
            </nav>
          )}
        </div>
      )}
    </>
  );
}
