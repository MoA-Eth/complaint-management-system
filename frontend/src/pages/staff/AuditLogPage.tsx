import { Fragment, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useSearchParams } from 'react-router';
import { Button } from 'react-aria-components';
import { useAuditLog, type AuditItem } from '@/api/staff';
import {
  DateInput,
  FilterSelect,
  PageHeader,
  SmallButton,
  tableClass,
  tdClass,
  thClass,
} from '@/components/staff/controls';
import { Icon } from '@/components/staff/Icon';
import { QueryError } from '@/components/staff/QueryError';
import { actionLabel, AUDIT_GROUPS } from '@/features/audit/actions';
import { formatDateTime } from '@/lib/format';

const ACTOR_TYPES = ['PUBLIC', 'STAFF', 'SYSTEM'] as const;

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
    <div className="bg-surface-muted grid gap-4 p-4 text-sm md:grid-cols-2">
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
  const [params, setParams] = useSearchParams();
  const filters = {
    action: params.get('action') ?? '',
    actorType: params.get('actorType') ?? '',
    from: params.get('from') ?? '',
    to: params.get('to') ?? '',
  };
  const audit = useAuditLog(filters);
  const [open, setOpen] = useState<Set<string>>(new Set());

  const update = (key: keyof typeof filters, value: string) => {
    const next = new URLSearchParams(params);
    if (value) next.set(key, value);
    else next.delete(key);
    setParams(next);
  };
  const toggle = (id: string) =>
    setOpen((current) => {
      const next = new Set(current);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  const items = audit.data?.pages.flatMap((page) => page.items) ?? [];

  return (
    <>
      <PageHeader title={t('audit.title')} description={t('audit.lead')} />

      <div className="bg-surface-muted mb-6 grid gap-3 p-4 sm:grid-cols-2 lg:grid-cols-4">
        <FilterSelect
          label={t('audit.what')}
          allLabel={t('audit.allActivity')}
          value={filters.action}
          onChange={(value) => update('action', value)}
          options={AUDIT_GROUPS.map((group) => ({
            value: group.value,
            label: t(`auditGroups.${group.key}`),
          }))}
        />
        <FilterSelect
          label={t('audit.who')}
          allLabel={t('audit.everyone')}
          value={filters.actorType}
          onChange={(value) => update('actorType', value)}
          options={ACTOR_TYPES.map((type) => ({ value: type, label: t(`actorTypes.${type}`) }))}
        />
        <DateInput
          id="audit-from"
          label={t('audit.from')}
          value={filters.from}
          onChange={(v) => update('from', v)}
        />
        <DateInput
          id="audit-to"
          label={t('audit.to')}
          value={filters.to}
          onChange={(v) => update('to', v)}
        />
      </div>

      {audit.isPending && <p>{t('common.loading')}</p>}
      {audit.isError && <QueryError error={audit.error} onRetry={() => void audit.refetch()} />}
      {audit.data && items.length === 0 && <p>{t('audit.none')}</p>}

      {items.length > 0 && (
        <div className="relative overflow-x-auto">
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
                    <tr className={expanded ? 'bg-surface-muted' : ''}>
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
                          className="text-link data-[focus-visible]:bg-focus data-[focus-visible]:text-ink inline-flex cursor-default items-center gap-1 text-sm underline underline-offset-2 outline-none"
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

      {audit.hasNextPage && (
        <SmallButton
          className="mt-6"
          isDisabled={audit.isFetchingNextPage}
          onPress={() => void audit.fetchNextPage()}
        >
          {audit.isFetchingNextPage ? t('common.loading') : t('audit.more')}
        </SmallButton>
      )}
    </>
  );
}
