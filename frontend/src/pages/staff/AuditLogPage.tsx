import { Fragment, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import { Button } from 'react-aria-components';
import { useAuditLog, type AuditItem } from '@/api/staff';
import {
  DateInput,
  FilterSelect,
  PageHeader,
  SearchInput,
  SmallButton,
  tableClass,
  tdClass,
  thClass,
  rowClass,
} from '@/components/staff/controls';
import { Icon } from '@/components/staff/Icon';
import { Pagination, ResultBar, useShowing } from '@/components/staff/Pagination';
import { QueryError } from '@/components/staff/QueryError';
import { actionLabel, AUDIT_GROUPS } from '@/features/audit/actions';
import { useListParams } from '@/features/lists/useListParams';
import { formatDateTime } from '@/lib/format';

const ACTOR_TYPES = ['PUBLIC', 'STAFF', 'SYSTEM'] as const;
const FILTERS = ['action', 'actorType', 'from', 'to'] as const;

function Who({ item }: { item: AuditItem }) {
  const { t } = useTranslation();
  if (item.actor?.name) {
    return (
      <>
        <span className="block">{item.actor.name}</span>
        <span className="text-ink-muted block text-sm break-all">{item.actor.email}</span>
      </>
    );
  }
  return <span className="text-ink-muted">{t(`actorTypes.${item.actorType}`)}</span>;
}

function What({ item }: { item: AuditItem }) {
  if (item.entityType === 'complaint' && item.entityLabel) {
    return <Link to={`/app/complaints/${item.entityId}`}>{item.entityLabel}</Link>;
  }
  return (
    <span className="break-all">{item.entityLabel ?? `${item.entityType} ${item.entityId}`}</span>
  );
}

/** before / after as readable JSON; the audit log keeps them exactly as written. */
function Details({ item }: { item: AuditItem }) {
  const { t } = useTranslation();
  const json = (value: unknown) => JSON.stringify(value, null, 2);
  return (
    <div className="bg-surface-muted grid gap-4 rounded-[var(--radius-control)] p-4 text-sm md:grid-cols-2">
      {item.before != null && (
        <div>
          <p className="font-semibold">{t('audit.before')}</p>
          <pre className="mt-1 overflow-x-auto break-all whitespace-pre-wrap">
            {json(item.before)}
          </pre>
        </div>
      )}
      {item.after != null && (
        <div>
          <p className="font-semibold">{t('audit.after')}</p>
          <pre className="mt-1 overflow-x-auto break-all whitespace-pre-wrap">
            {json(item.after)}
          </pre>
        </div>
      )}
      <dl className="space-y-1 md:col-span-2">
        <div>
          <dt className="inline font-semibold">{t('audit.ip')}: </dt>
          <dd className="inline">{item.ipAddress ?? '-'}</dd>
        </div>
        <div>
          <dt className="inline font-semibold">{t('audit.userAgent')}: </dt>
          <dd className="inline break-all">{item.userAgent ?? '-'}</dd>
        </div>
        <div>
          <dt className="inline font-semibold">{t('audit.requestId')}: </dt>
          <dd className="inline break-all">{item.requestId ?? '-'}</dd>
        </div>
        <div>
          <dt className="inline font-semibold">{t('audit.entryId')}: </dt>
          <dd className="inline">{item.id}</dd>
        </div>
      </dl>
    </div>
  );
}

export function AuditLogPage() {
  const { t, i18n } = useTranslation();
  const list = useListParams(FILTERS);
  const audit = useAuditLog({
    q: list.q,
    page: list.page,
    ...Object.fromEntries(FILTERS.map((key) => [key, list.filter(key)])),
  });
  const showing = useShowing(audit.data);
  const [open, setOpen] = useState<Set<string>>(new Set());

  const toggle = (id: string) =>
    setOpen((current) => {
      const next = new Set(current);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  const items = audit.data?.items ?? [];

  return (
    <>
      <PageHeader title={t('audit.title')} description={t('audit.lead')} />

      <search>
        <form
          onSubmit={list.onSearch}
          className="bg-surface-muted border-line-soft mb-6 grid gap-3 rounded-[var(--radius-control)] border p-4 sm:grid-cols-2 lg:grid-cols-[minmax(0,2fr)_repeat(4,minmax(0,1fr))]"
        >
          <div className="flex items-end gap-2 sm:col-span-2 lg:col-span-1">
            <div className="min-w-0 flex-1">
              <SearchInput
                label={t('audit.search')}
                placeholder={t('audit.searchPlaceholder')}
                value={list.search}
                onChange={list.setSearch}
              />
            </div>
            <SmallButton type="submit" variant="primary">
              {t('lists.searchButton')}
            </SmallButton>
          </div>
          <FilterSelect
            label={t('audit.what')}
            allLabel={t('audit.allActivity')}
            value={list.filter('action')}
            onChange={(action) => list.update({ action })}
            options={AUDIT_GROUPS.map((group) => ({
              value: group.value,
              label: t(`auditGroups.${group.key}`),
            }))}
          />
          <FilterSelect
            label={t('audit.who')}
            allLabel={t('audit.everyone')}
            value={list.filter('actorType')}
            onChange={(actorType) => list.update({ actorType })}
            options={ACTOR_TYPES.map((type) => ({ value: type, label: t(`actorTypes.${type}`) }))}
          />
          <DateInput
            id="audit-from"
            label={t('audit.from')}
            value={list.filter('from')}
            onChange={(from) => list.update({ from })}
          />
          <DateInput
            id="audit-to"
            label={t('audit.to')}
            value={list.filter('to')}
            onChange={(to) => list.update({ to })}
          />
        </form>
      </search>

      <ResultBar
        summary={
          showing
            ? showing.count === 0
              ? t('audit.none')
              : t('audit.showing', showing)
            : audit.isPending
              ? t('common.loading')
              : ''
        }
        onClear={list.hasFilters ? list.clear : undefined}
      />
      {audit.isError && <QueryError error={audit.error} onRetry={() => void audit.refetch()} />}

      {items.length > 0 && (
        <div className={`relative overflow-x-auto ${audit.isPlaceholderData ? 'opacity-60' : ''}`}>
          <table className={`${tableClass} min-w-[44rem]`}>
            <thead>
              <tr>
                <th className={thClass}>{t('audit.when')}</th>
                <th className={thClass}>{t('audit.action')}</th>
                <th className={thClass}>{t('audit.who')}</th>
                <th className={thClass}>{t('audit.subject')}</th>
                <th className={thClass}>
                  <span className="sr-only">{t('audit.details')}</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {items.map((item) => {
                const expanded = open.has(item.id);
                return (
                  <Fragment key={item.id}>
                    <tr className={expanded ? 'bg-surface-muted' : rowClass}>
                      <td className={`${tdClass} text-sm whitespace-nowrap`}>
                        {formatDateTime(item.occurredAt, i18n.language)}
                      </td>
                      <td className={tdClass}>{actionLabel(t, item.action)}</td>
                      <td className={tdClass}>
                        <Who item={item} />
                      </td>
                      <td className={tdClass}>
                        <What item={item} />
                      </td>
                      <td className={`${tdClass} text-right`}>
                        <Button
                          aria-expanded={expanded}
                          aria-controls={`audit-${item.id}`}
                          onPress={() => toggle(item.id)}
                          className="text-link data-[focus-visible]:outline-focus-ring inline-flex cursor-default items-center gap-1 rounded-[2px] text-sm font-semibold outline-none data-[focus-visible]:outline-2 data-[focus-visible]:outline-offset-2 data-[hovered]:underline"
                        >
                          {expanded ? t('audit.hide') : t('audit.details')}
                          <span className="sr-only">: {actionLabel(t, item.action)}</span>
                          <Icon
                            name="chevronRight"
                            className={`size-4 transition-transform ${expanded ? 'rotate-90' : ''}`}
                          />
                        </Button>
                      </td>
                    </tr>
                    {expanded && (
                      <tr id={`audit-${item.id}`}>
                        <td colSpan={5} className="border-rule border-b p-0">
                          <Details item={item} />
                        </td>
                      </tr>
                    )}
                  </Fragment>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {audit.data && <Pagination info={audit.data} onPage={list.setPage} />}
    </>
  );
}
