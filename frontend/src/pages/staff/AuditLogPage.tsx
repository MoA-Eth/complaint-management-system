import { Fragment, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import { Button } from 'react-aria-components';
import { useAuditLog, type AuditItem } from '@/api/staff';
import {
  PageHeader,
  tableClass,
  tdClass,
  thClass,
  rowClass,
  Panel,
} from '@/components/staff/controls';
import { PageToolbar, useFilterChips, type ToolbarFilter } from '@/features/lists/PageToolbar';
import { Icon } from '@/components/staff/Icon';
import { Pagination, ResultBar, useShowing } from '@/components/staff/Pagination';
import { QueryError } from '@/components/staff/QueryError';
import { AUDIT_GROUPS } from '@/features/audit/actions';
import { describeDetails, entryLabel, statusChange } from '@/features/audit/details';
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
    return <Link to={`/complaints/${item.entityId}`}>{item.entityLabel}</Link>;
  }
  return (
    <span className="break-all">{item.entityLabel ?? `${item.entityType} ${item.entityId}`}</span>
  );
}

/** What the entry recorded, in words, then where it came from. */
function Details({ item }: { item: AuditItem }) {
  const { t, i18n } = useTranslation();
  const rows = describeDetails(t, i18n.language, item);
  const compare = rows.some((row) => row.before !== undefined && row.after !== undefined);
  return (
    <div className="bg-surface-muted space-y-4 rounded-[var(--radius-control)] p-4 text-sm">
      {rows.length === 0 ? (
        <p className="text-ink-muted">{t('audit.noDetails')}</p>
      ) : compare ? (
        <table className="w-full max-w-3xl border-collapse text-left">
          <thead>
            <tr>
              <th scope="col" className="border-rule border-b py-1 pr-4 font-semibold">
                {t('audit.field')}
              </th>
              <th scope="col" className="border-rule border-b py-1 pr-4 font-semibold">
                {t('audit.before')}
              </th>
              <th scope="col" className="border-rule border-b py-1 font-semibold">
                {t('audit.after')}
              </th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={row.key}>
                <th scope="row" className="border-rule border-b py-1 pr-4 align-top font-normal">
                  {row.label}
                </th>
                <td className="border-rule text-ink-muted border-b py-1 pr-4 align-top break-words">
                  {row.before ?? '-'}
                </td>
                <td className="border-rule border-b py-1 align-top break-words">
                  {row.after ?? '-'}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      ) : (
        <dl className="grid max-w-3xl gap-x-4 gap-y-1 sm:grid-cols-[minmax(10rem,auto)_1fr]">
          {rows.map((row) => (
            <Fragment key={row.key}>
              <dt className="font-semibold">{row.label}</dt>
              <dd className="break-words">{row.after ?? row.before}</dd>
            </Fragment>
          ))}
        </dl>
      )}
      <div>
        <p className="font-semibold">{t('audit.technical')}</p>
        <dl className="text-ink-muted mt-1 space-y-1">
          <div>
            <dt className="inline">{t('audit.ip')}: </dt>
            <dd className="inline">{item.ipAddress ?? '-'}</dd>
          </div>
          <div>
            <dt className="inline">{t('audit.userAgent')}: </dt>
            <dd className="inline break-all">{item.userAgent ?? '-'}</dd>
          </div>
          <div>
            <dt className="inline">{t('audit.requestId')}: </dt>
            <dd className="inline break-all">{item.requestId ?? '-'}</dd>
          </div>
          <div>
            <dt className="inline">{t('audit.entryId')}: </dt>
            <dd className="inline">{item.id}</dd>
          </div>
        </dl>
      </div>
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

  const toolbarFilters: ToolbarFilter[] = [
    {
      kind: 'select',
      id: 'action',
      label: t('audit.what'),
      allLabel: t('audit.allActivity'),
      value: list.filter('action'),
      onChange: (action) => list.update({ action }),
      options: AUDIT_GROUPS.map((group) => ({
        value: group.value,
        label: t(`auditGroups.${group.key}`),
      })),
    },
    {
      kind: 'select',
      id: 'actorType',
      label: t('audit.who'),
      allLabel: t('audit.everyone'),
      value: list.filter('actorType'),
      onChange: (actorType) => list.update({ actorType }),
      options: ACTOR_TYPES.map((type) => ({ value: type, label: t(`actorTypes.${type}`) })),
    },
    {
      kind: 'date',
      id: 'audit-from',
      label: t('audit.from'),
      value: list.filter('from'),
      onChange: (from) => list.update({ from }),
    },
    {
      kind: 'date',
      id: 'audit-to',
      label: t('audit.to'),
      value: list.filter('to'),
      onChange: (to) => list.update({ to }),
    },
  ];
  const chips = useFilterChips(toolbarFilters, { value: list.q, onRemove: list.clearSearch });
  const items = audit.data?.items ?? [];

  return (
    <>
      <PageHeader
        eyebrow={t('pageGroups.administration')}
        title={t('audit.title')}
        description={t('audit.lead')}
      />

      <Panel label={t('audit.title')}>
        <PageToolbar
          search={{
            label: t('audit.search'),
            placeholder: t('audit.searchPlaceholder'),
            value: list.search,
            onChange: list.setSearch,
            onSubmit: list.onSearch,
          }}
          filters={toolbarFilters}
        />

        <ResultBar
          summary={
            showing
              ? showing.count === 0
                ? t('audit.none')
                : ''
              : audit.isPending
                ? t('common.loading')
                : ''
          }
          onClear={list.hasFilters ? list.clear : undefined}
          chips={chips}
        />
        {audit.isError && <QueryError error={audit.error} onRetry={() => void audit.refetch()} />}

        {items.length > 0 && (
          <div
            className={`relative overflow-x-auto ${audit.isPlaceholderData ? 'opacity-60' : ''}`}
          >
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
                        <td className={tdClass}>
                          <span className="block">{entryLabel(t, item)}</span>
                          {statusChange(t, item) && (
                            <span className="text-ink-muted block text-sm">
                              {statusChange(t, item)}
                            </span>
                          )}
                        </td>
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
                            <span className="sr-only">: {entryLabel(t, item)}</span>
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

        {audit.data && audit.data.total > 0 && (
          <Pagination
            info={audit.data}
            onPage={list.setPage}
            summary={showing ? t('audit.showing', showing) : undefined}
          />
        )}
      </Panel>
    </>
  );
}
