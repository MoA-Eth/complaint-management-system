import { useTranslation } from 'react-i18next';
import { Button as AriaButton } from 'react-aria-components';
import { Link } from 'react-router';
import { useMe } from '@/api/auth';
import { COMPLAINT_STATUSES, useAllCategories } from '@/api/complaints';
import {
  CHANNELS,
  PRIORITIES,
  useAdminWorkUnits,
  useStaffComplaints,
  type StaffComplaintListItem,
} from '@/api/staff';
import {
  Tag,
  tableClass,
  tdClass,
  thClass,
  type Option,
  rowClass,
  PageHeader,
  Panel,
} from '@/components/staff/controls';
import { Icon } from '@/components/staff/Icon';
import { PageToolbar, useFilterChips, type ToolbarFilter } from '@/features/lists/PageToolbar';
import { Pagination, ResultBar, useShowing } from '@/components/staff/Pagination';
import { QueryError } from '@/components/staff/QueryError';
import { StatusTag } from '@/components/ui/StatusTag';
import { Hint } from '@/components/ui/Hint';
import { useListParams } from '@/features/lists/useListParams';
import { can, hasCommitteeMenu, ownCasesOnly } from '@/features/staff/permissions';
import { formatMediumDate, formatTime, localized } from '@/lib/format';
import { FINISHED, PriorityTag } from '@/features/cases/Priority';

/** Table cells, centred on the row as in the design. */
const cell = tdClass.replace('align-top', 'align-middle').replace('px-3', 'px-2.5');
const head = thClass.replace('px-3', 'px-2.5');

const FILTERS = [
  'status',
  'priority',
  'due',
  'flag',
  'assignee',
  'tipTypeId',
  'workUnitId',
  'channel',
  'from',
  'to',
] as const;

function Flags({
  complaint,
  plain = false,
}: {
  complaint: StaffComplaintListItem;
  /** No hover hints: for the phone card, which is one link (and phones do not hover). */
  plain?: boolean;
}) {
  const { t } = useTranslation();
  const hint = (text: string) => (plain ? undefined : text);
  const sensitive = complaint.tipTypes.some((type) => type.isSensitive);
  return (
    <span className={plain ? 'contents' : 'mt-1 flex flex-wrap gap-1'}>
      {complaint.escalatedAt && (
        <Tag tone="danger" hint={hint(t('hints.escalated'))}>
          {t('complaints.escalated')}
        </Tag>
      )}
      {complaint.isCommitteeMember ? (
        <Tag tone="info" hint={hint(t('hints.committeeMember'))}>
          {t('committee.memberTag')}
        </Tag>
      ) : (
        complaint.committeeSize > 0 && (
          <Tag hint={hint(t('hints.committee'))}>{t('committee.tag')}</Tag>
        )
      )}
      {sensitive && (
        <Tag tone="danger" hint={hint(t('hints.sensitive'))}>
          {t('complaints.sensitive')}
        </Tag>
      )}
      {complaint.isAnonymous && (
        <Tag hint={hint(t('hints.anonymous'))}>{t('complaints.anonymous')}</Tag>
      )}
    </span>
  );
}

/** "22 Sep, 16:30", or where the clock stands: stopped, overdue, or finished. */
function SlaTarget({ complaint }: { complaint: StaffComplaintListItem }) {
  const { t, i18n } = useTranslation();
  if (!complaint.dueAt || FINISHED.includes(complaint.status)) {
    return <span className="text-ink-muted">—</span>;
  }
  if (complaint.overdue) {
    return (
      <Hint text={t('hints.overdue', { date: formatMediumDate(complaint.dueAt, i18n.language) })}>
        <span className="text-error font-semibold">{t('priority.overdue')}</span>
      </Hint>
    );
  }
  if (complaint.slaPaused) {
    return (
      <Hint text={t('hints.paused')}>
        <span className="text-ink-muted">{t('priority.paused')}</span>
      </Hint>
    );
  }
  return (
    <Hint text={t('hints.dueOn')}>
      <span className="block whitespace-nowrap">
        {formatMediumDate(complaint.dueAt, i18n.language)}
        <span className="text-ink-muted block">{formatTime(complaint.dueAt, i18n.language)}</span>
      </span>
    </Hint>
  );
}

/** Quick views above the list: each sets the "assigned to", "target date", "status" and "waiting" filters. */
const VIEW_KEYS = ['assignee', 'due', 'status', 'flag'] as const;
type View = 'all' | 'mine' | 'today' | 'overdue' | 'waiting';
const VIEWS: Record<View, Partial<Record<(typeof VIEW_KEYS)[number], string>>> = {
  all: {},
  mine: { assignee: 'me' },
  today: { due: 'today' },
  overdue: { due: 'overdue' },
  waiting: { flag: 'awaiting_info' },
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
    <fieldset className="-mx-3 mb-3 flex min-w-0 [scrollbar-width:none] gap-1 overflow-x-auto px-3 sm:mx-0 sm:mb-4 sm:flex-wrap sm:overflow-visible sm:px-0">
      <legend className="sr-only">{t('complaints.views.label')}</legend>
      {views.map((view) => (
        <AriaButton
          key={view}
          aria-pressed={current === view}
          onPress={() => onChange(view)}
          className={
            'h-9 shrink-0 cursor-default rounded-[var(--radius-control)] px-3 text-sm font-semibold whitespace-nowrap outline-none ' +
            'data-[focus-visible]:outline-focus-ring data-[focus-visible]:outline-2 ' +
            (current === view
              ? 'bg-brand/10 text-brand'
              : 'text-ink-muted data-[hovered]:bg-ghost-hover data-[hovered]:text-ink')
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
  // Case officers, by default: only the cases they lead or sit on the committee of.
  const isCaseOfficer = user !== undefined && ownCasesOnly(user);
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
      options: [
        { value: 'overdue', label: t('priority.overdueOnly') },
        { value: 'today', label: t('priority.dueTodayOnly') },
        { value: 'soon', label: t('priority.dueSoonOnly') },
      ],
    },
    // Case officers only ever see their own cases, so the choice would mean nothing to them.
    ...(isCaseOfficer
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
  const views: View[] = isCaseOfficer
    ? ['all', 'today', 'overdue', 'waiting']
    : ['all', 'mine', 'today', 'overdue', 'waiting'];
  const currentView = views.find((view) =>
    VIEW_KEYS.every((key) => filter(key) === (VIEWS[view][key] ?? '')),
  );

  const title = isCaseOfficer
    ? t('staffNav.myCases')
    : committeeView
      ? t('staffNav.myCommitteeCases')
      : t('complaints.queueTitle');
  const lead = isCaseOfficer
    ? t('complaints.leadCaseOfficer')
    : committeeView
      ? t('complaints.leadCommittee')
      : t('complaints.queueLead');
  const summary = showing
    ? showing.count === 0
      ? t('complaints.noneFound')
      : t('complaints.showing', showing)
    : complaints.isPending
      ? t('common.loading')
      : '';

  return (
    <>
      <PageHeader
        eyebrow={t('pageGroups.operations')}
        title={title}
        description={lead}
        actions={
          user &&
          can(user, 'VIEW_REPORTS') && (
            <Link
              to="/reports"
              className="border-brand bg-brand hover:border-brand-dark hover:bg-brand-dark inline-flex min-h-10 items-center gap-2 rounded-[var(--radius-control)] border px-3 text-sm font-semibold !text-white !no-underline"
            >
              <Icon name="download" className="size-4" />
              {t('complaints.export')}
            </Link>
          )
        }
      />

      <Panel label={title}>
        <QuickViews
          current={currentView}
          views={views}
          onChange={(view) =>
            update({ assignee: '', due: '', status: '', flag: '', ...VIEWS[view] })
          }
        />

        <PageToolbar
          pinned={['status', 'channel', 'priority', 'workUnitId']}
          search={{
            label: t('complaints.search'),
            placeholder: t('complaints.searchPlaceholder'),
            value: list.search,
            onChange: list.setSearch,
            onSubmit: list.onSearch,
          }}
          filters={toolbarFilters}
        />

        {(chips.length > 0 || !data?.items.length) && (
          <ResultBar
            summary={data && data.items.length > 0 ? '' : summary}
            onClear={list.hasFilters ? list.clear : undefined}
            chips={chips}
          />
        )}

        {complaints.isError && (
          <QueryError error={complaints.error} onRetry={() => void complaints.refetch()} />
        )}

        {data && data.items.length > 0 && (
          <div className={complaints.isPlaceholderData ? 'opacity-60' : ''}>
            {/* Phones: one block per complaint */}
            <ul className="border-line-soft border-t xl:hidden">
              {data.items.map((complaint) => {
                const types = [
                  ...complaint.tipTypes.map((type) => localized(type.name, i18n.language)),
                  ...(complaint.otherTipType ? [complaint.otherTipType] : []),
                ];
                const meta = [
                  complaint.workUnit && localized(complaint.workUnit.name, i18n.language),
                  complaint.assignee?.name,
                  t(`channels.${complaint.channel}`),
                ].filter(Boolean);
                return (
                  <li key={complaint.id} className="border-line-soft border-b">
                    {/* The whole card opens the case: an easy target for a thumb. */}
                    <Link
                      to={`/complaints/${complaint.id}`}
                      className="hover:bg-row-hover !text-ink -mx-1 flex items-start gap-2 rounded-[var(--radius-control)] px-1 py-3 !no-underline"
                    >
                      <span className="min-w-0 flex-1">
                        <span className="flex items-baseline justify-between gap-2">
                          <span className="text-brand font-bold">{complaint.referenceNumber}</span>
                          <span className="text-ink-muted shrink-0 text-xs">
                            {formatMediumDate(complaint.receivedAt, i18n.language)},{' '}
                            {formatTime(complaint.receivedAt, i18n.language)}
                          </span>
                        </span>
                        <span className="mt-0.5 line-clamp-2 block font-semibold break-words">
                          {complaint.summary}
                        </span>
                        {types.length > 0 && (
                          <span className="text-ink-muted mt-0.5 block truncate text-sm">
                            {types.join(', ')}
                          </span>
                        )}
                        <span className="mt-2 flex flex-wrap items-center gap-1.5 text-sm">
                          <StatusTag status={complaint.status} />
                          <PriorityTag priority={complaint.priority} plain />
                          {complaint.overdue && <Tag tone="danger">{t('priority.overdue')}</Tag>}
                          <Flags complaint={complaint} plain />
                        </span>
                        {meta.length > 0 && (
                          <span className="text-ink-muted mt-1.5 block truncate text-sm">
                            {meta.join(' · ')}
                          </span>
                        )}
                      </span>
                      <Icon name="chevronRight" className="text-ink-muted mt-1 size-4" />
                    </Link>
                  </li>
                );
              })}
            </ul>

            {/* Wide screens: a table, one short row per case */}
            <div className="hidden overflow-x-auto xl:block">
              <table className={tableClass}>
                <thead>
                  <tr>
                    <th className={head}>{t('complaints.reference')}</th>
                    <th className={head}>{t('complaints.subject')}</th>
                    <th className={head}>{t('complaints.workUnit')}</th>
                    <th className={head}>{t('priority.label')}</th>
                    <th className={head}>{t('complaints.status')}</th>
                    <th className={head}>
                      {t('complaints.slaTarget')}{' '}
                      <Hint
                        text={t('hints.slaTarget')}
                        label={t('hints.about', { name: t('complaints.slaTarget') })}
                      >
                        <Icon name="info" className="size-3.5 align-[-2px]" />
                      </Hint>
                    </th>
                    <th className={head}>{t('complaints.open')}</th>
                  </tr>
                </thead>
                <tbody>
                  {data.items.map((complaint) => {
                    const restricted = complaint.tipTypes.some((type) => type.isSensitive);
                    return (
                      <tr key={complaint.id} className={rowClass}>
                        <td className={`${cell} whitespace-nowrap`}>
                          <Link
                            to={`/complaints/${complaint.id}`}
                            className="!text-brand font-bold !no-underline hover:!underline"
                          >
                            {complaint.referenceNumber}
                          </Link>
                          <span className="text-ink-muted block text-sm">
                            {t(`channels.${complaint.channel}`)}
                          </span>
                        </td>
                        <td className={cell}>
                          {/* One line keeps rows short; the full text is on the case page. */}
                          <span
                            className="line-clamp-2 max-w-[15rem] min-w-40 font-semibold break-words min-[1340px]:max-w-[20rem] 2xl:line-clamp-1 2xl:max-w-[28rem]"
                            title={complaint.summary}
                          >
                            {complaint.summary}
                          </span>
                        </td>
                        <td className={cell}>
                          {complaint.workUnit ? (
                            localized(complaint.workUnit.name, i18n.language)
                          ) : (
                            <span className="text-ink-muted">—</span>
                          )}
                        </td>
                        <td className={cell}>
                          {complaint.priority ? (
                            <PriorityTag priority={complaint.priority} />
                          ) : (
                            <span className="text-ink-muted">—</span>
                          )}
                        </td>
                        <td className={cell}>
                          <StatusTag status={complaint.status} wrap hint />
                        </td>
                        <td className={`${cell} text-sm`}>
                          <SlaTarget complaint={complaint} />
                        </td>
                        <td className={cell}>
                          <Hint
                            focusable="native"
                            text={t(
                              restricted ? 'complaints.openRestricted' : 'complaints.openCase',
                              { reference: complaint.referenceNumber },
                            )}
                          >
                            <Link
                              to={`/complaints/${complaint.id}`}
                              aria-label={t(
                                restricted ? 'complaints.openRestricted' : 'complaints.openCase',
                                { reference: complaint.referenceNumber },
                              )}
                              className="!text-ink hover:bg-ghost-hover inline-flex size-8 items-center justify-center rounded-[var(--radius-control)]"
                            >
                              <Icon name={restricted ? 'lock' : 'arrowRight'} className="size-4" />
                            </Link>
                          </Hint>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            <Pagination info={data} onPage={list.setPage} summary={summary} />
          </div>
        )}
      </Panel>
    </>
  );
}
