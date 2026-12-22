import { useTranslation } from 'react-i18next';
import { Button as AriaButton } from 'react-aria-components';
import { Link } from 'react-router';
import { useMe } from '@/api/auth';
import { COMPLAINT_STATUSES, REPORT_KINDS, useAllCategories } from '@/api/complaints';
import {
  CHANNELS,
  PRIORITIES,
  useAdminWorkUnits,
  useStaffComplaints,
  type StaffComplaintListItem,
} from '@/api/staff';
import {
  PageHeader,
  Tag,
  tableClass,
  tdClass,
  thClass,
  type Option,
  rowClass,
} from '@/components/staff/controls';
import { PageToolbar, useFilterChips, type ToolbarFilter } from '@/features/lists/PageToolbar';
import { Pagination, ResultBar, useShowing } from '@/components/staff/Pagination';
import { QueryError } from '@/components/staff/QueryError';
import { StatusTag } from '@/components/ui/StatusTag';
import { useListParams } from '@/features/lists/useListParams';
import { hasCommitteeMenu, ownCasesOnly } from '@/features/staff/permissions';
import { formatDateTime, formatMediumDate, formatTime, localized } from '@/lib/format';
import { DueDate, PriorityTag } from '@/features/cases/Priority';
import { KindTag } from '@/features/cases/KindTag';

const FILTERS = [
  'kind',
  'status',
  'priority',
  'due',
  'assignee',
  'tipTypeId',
  'workUnitId',
  'channel',
  'from',
  'to',
] as const;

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
  return (
    <span className="mt-1 flex flex-wrap gap-1">
      <KindTag kind={complaint.kind} />
      {complaint.escalatedAt && <Tag tone="danger">{t('complaints.escalated')}</Tag>}
      {complaint.isCommitteeMember ? (
        <Tag tone="info">{t('committee.memberTag')}</Tag>
      ) : (
        complaint.committeeSize > 0 && <Tag>{t('committee.tag')}</Tag>
      )}
      {sensitive && <Tag tone="danger">{t('complaints.sensitive')}</Tag>}
      {complaint.isAnonymous && <Tag>{t('complaints.anonymous')}</Tag>}
    </span>
  );
}

/** Quick views above the list: each sets the "assigned to", "target date" and "status" filters. */
const VIEW_KEYS = ['assignee', 'due', 'status'] as const;
type View = 'all' | 'mine' | 'overdue' | 'waiting';
const VIEWS: Record<View, Partial<Record<(typeof VIEW_KEYS)[number], string>>> = {
  all: {},
  mine: { assignee: 'me' },
  overdue: { due: 'overdue' },
  waiting: { status: 'AWAITING_INFORMATION' },
};

function QuickViews({
  current,
  views,
  onChange,
}: {
  current: View | undefined;
  views: View[];
  onChange: (view: View) => void;
}) {
  const { t } = useTranslation();
  return (
    <fieldset className="border-line-soft mb-4 flex min-w-0 flex-wrap gap-x-1 border-b">
      <legend className="sr-only">{t('complaints.views.label')}</legend>
      {views.map((view) => (
        <AriaButton
          key={view}
          aria-pressed={current === view}
          onPress={() => onChange(view)}
          className={
            '-mb-px shrink-0 cursor-default border-b-2 px-3 py-2 text-base font-semibold whitespace-nowrap outline-none ' +
            'data-[focus-visible]:outline-focus-ring data-[focus-visible]:outline-2 ' +
            (current === view
              ? 'border-brand text-brand'
              : 'text-ink-muted data-[hovered]:text-ink border-transparent')
          }
        >
          {t(`complaints.views.${view}`)}
        </AriaButton>
      ))}
    </fieldset>
  );
}

export function ComplaintsPage() {
  const { t, i18n } = useTranslation();
  const list = useListParams(FILTERS);
  const { filter, update } = list;
  const user = useMe().data?.user;
  // Investigators, by default: only the cases they lead or sit on the committee of.
  const isInvestigator = user !== undefined && ownCasesOnly(user);
  const complaints = useStaffComplaints({
    q: list.q,
    page: list.page,
    ...Object.fromEntries(FILTERS.map((key) => [key, filter(key)])),
  });
  const categories = useAllCategories();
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
  const toolbarFilters: ToolbarFilter[] = [
    {
      kind: 'select',
      id: 'kind',
      label: t('complaints.kind'),
      allLabel: t('complaints.all'),
      value: filter('kind'),
      onChange: (kind) => update({ kind }),
      options: REPORT_KINDS.map((k) => ({ value: k, label: t(`kinds.${k}`) })),
    },
    {
      kind: 'select',
      id: 'status',
      label: t('complaints.status'),
      allLabel: t('complaints.all'),
      value: filter('status'),
      onChange: (status) => update({ status }),
      options: COMPLAINT_STATUSES.map((s) => ({ value: s, label: t(`status.${s}`) })),
    },
    {
      kind: 'select',
      id: 'priority',
      label: t('priority.label'),
      allLabel: t('complaints.all'),
      value: filter('priority'),
      onChange: (priority) => update({ priority }),
      options: PRIORITIES.map((p) => ({ value: p, label: t(`priority.${p}`) })),
    },
    {
      kind: 'select',
      id: 'due',
      label: t('priority.dueFilter'),
      allLabel: t('complaints.all'),
      value: filter('due'),
      onChange: (due) => update({ due }),
      options: [{ value: 'overdue', label: t('priority.overdueOnly') }],
    },
    // Investigators only ever see their own cases, so the choice would mean nothing to them.
    ...(isInvestigator
      ? []
      : [
          {
            kind: 'select' as const,
            id: 'assignee',
            label: t('complaints.assignedTo'),
            allLabel: t('complaints.all'),
            value: filter('assignee'),
            onChange: (assignee: string) => update({ assignee }),
            options: [
              { value: 'me', label: t('complaints.assignedToMe') },
              { value: 'none', label: t('complaints.notAssigned') },
            ],
          },
        ]),
    {
      kind: 'select',
      id: 'tipTypeId',
      label: t('complaints.tipType'),
      allLabel: t('complaints.all'),
      value: filter('tipTypeId'),
      onChange: (tipTypeId) => update({ tipTypeId }),
      options: tipTypeOptions,
    },
    {
      kind: 'select',
      id: 'workUnitId',
      label: t('complaints.workUnit'),
      allLabel: t('complaints.all'),
      value: filter('workUnitId'),
      onChange: (workUnitId) => update({ workUnitId }),
      options: workUnitOptions,
    },
    {
      kind: 'select',
      id: 'channel',
      label: t('complaints.channel'),
      allLabel: t('complaints.all'),
      value: filter('channel'),
      onChange: (channel) => update({ channel }),
      options: CHANNELS.map((c) => ({ value: c, label: t(`channels.${c}`) })),
    },
    {
      kind: 'date',
      id: 'received-from',
      label: t('complaints.receivedFrom'),
      value: filter('from'),
      onChange: (from) => update({ from }),
    },
    {
      kind: 'date',
      id: 'received-to',
      label: t('complaints.receivedTo'),
      value: filter('to'),
      onChange: (to) => update({ to }),
    },
  ];
  const chips = useFilterChips(toolbarFilters, { value: list.q, onRemove: list.clearSearch });
  const data = complaints.data;
  // An auditor's own committee cases, from the menu.
  const committeeView = user !== undefined && hasCommitteeMenu(user) && filter('assignee') === 'me';
  const views: View[] = isInvestigator
    ? ['all', 'overdue', 'waiting']
    : ['all', 'mine', 'overdue', 'waiting'];
  const currentView = views.find((view) =>
    VIEW_KEYS.every((key) => filter(key) === (VIEWS[view][key] ?? '')),
  );

  return (
    <>
      <PageHeader
        title={
          isInvestigator
            ? t('staffNav.myCases')
            : committeeView
              ? t('staffNav.myCommitteeCases')
              : t('complaints.title')
        }
        description={
          isInvestigator
            ? t('complaints.leadInvestigator')
            : committeeView
              ? t('complaints.leadCommittee')
              : t('complaints.lead')
        }
      />

      <QuickViews
        current={currentView}
        views={views}
        onChange={(view) => update({ assignee: '', due: '', status: '', ...VIEWS[view] })}
      />

      <PageToolbar
        search={{
          label: t('complaints.search'),
          placeholder: t('complaints.searchPlaceholder'),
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
              ? t('complaints.noneFound')
              : t('complaints.showing', showing)
            : complaints.isPending
              ? t('common.loading')
              : ''
        }
        onClear={list.hasFilters ? list.clear : undefined}
        chips={chips}
      />

      {complaints.isError && (
        <QueryError error={complaints.error} onRetry={() => void complaints.refetch()} />
      )}

      {data && data.items.length > 0 && (
        <div className={complaints.isPlaceholderData ? 'opacity-60' : ''}>
          {/* Phones: one block per complaint */}
          <ul className="border-line-soft border-t xl:hidden">
            {data.items.map((complaint) => (
              <li key={complaint.id} className="border-line-soft border-b py-3">
                <Link to={`/app/complaints/${complaint.id}`} className="font-bold">
                  {complaint.referenceNumber}
                </Link>
                <p className="mt-0.5 line-clamp-3 break-words">{complaint.summary}</p>
                <TypeLine complaint={complaint} />
                <div className="mt-2 flex flex-wrap items-center gap-2 text-sm">
                  <StatusTag status={complaint.status} />
                  <PriorityTag priority={complaint.priority} />
                  {complaint.overdue && <Tag tone="danger">{t('priority.overdue')}</Tag>}
                  {complaint.workUnit && (
                    <span>{localized(complaint.workUnit.name, i18n.language)}</span>
                  )}
                  {complaint.assignee && <span>· {complaint.assignee.name}</span>}
                  <span>· {t(`channels.${complaint.channel}`)}</span>
                  <span className="text-ink-muted">
                    {formatDateTime(complaint.receivedAt, i18n.language)}
                  </span>
                </div>
                <Flags complaint={complaint} />
              </li>
            ))}
          </ul>

          {/* Wide screens (sidebar plus seven columns): a table, one short row per case */}
          <div className="hidden overflow-x-auto xl:block">
            <table className={tableClass}>
              <thead>
                <tr>
                  <th className={thClass}>{t('complaints.reference')}</th>
                  <th className={thClass}>{t('complaints.subject')}</th>
                  <th className={thClass}>{t('complaints.workUnit')}</th>
                  <th className={thClass}>{t('complaints.assignedTo')}</th>
                  <th className={thClass}>{t('priority.label')}</th>
                  <th className={thClass}>{t('complaints.status')}</th>
                  <th className={thClass}>{t('priority.due')}</th>
                </tr>
              </thead>
              <tbody>
                {data.items.map((complaint) => (
                  <tr key={complaint.id} className={rowClass}>
                    <td className={`${tdClass} whitespace-nowrap`}>
                      <Link to={`/app/complaints/${complaint.id}`} className="font-bold">
                        {complaint.referenceNumber}
                      </Link>
                      <span className="text-ink-muted block text-sm">
                        {formatMediumDate(complaint.receivedAt, i18n.language)},{' '}
                        {formatTime(complaint.receivedAt, i18n.language)} ·{' '}
                        {t(`channels.${complaint.channel}`)}
                      </span>
                    </td>
                    <td className={tdClass}>
                      {/* One line keeps rows short; the full text is on the case page. */}
                      <div className="min-w-56">
                        <span className="line-clamp-1 break-words" title={complaint.summary}>
                          {complaint.summary}
                        </span>
                        <TypeLine complaint={complaint} />
                        <Flags complaint={complaint} />
                      </div>
                    </td>
                    <td className={tdClass}>
                      {complaint.workUnit ? (
                        localized(complaint.workUnit.name, i18n.language)
                      ) : (
                        <span className="text-ink-muted">—</span>
                      )}
                    </td>
                    <td className={tdClass}>
                      {complaint.assignee?.name ?? (
                        <span className="text-ink-muted" title={t('complaints.notAssigned')}>
                          —
                        </span>
                      )}
                    </td>
                    <td className={tdClass}>
                      {complaint.priority ? (
                        <PriorityTag priority={complaint.priority} />
                      ) : (
                        <span className="text-ink-muted">—</span>
                      )}
                    </td>
                    <td className={tdClass}>
                      <StatusTag status={complaint.status} />
                    </td>
                    <td className={`${tdClass} text-sm`}>
                      <DueDate complaint={complaint} compact />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <Pagination info={data} onPage={list.setPage} />
        </div>
      )}
    </>
  );
}
