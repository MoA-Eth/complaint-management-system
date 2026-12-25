import { Fragment, useState, type FormEvent } from 'react';
import { namesForApi, OtherLanguageNames, otherNames } from '@/features/i18n/OtherLanguageNames';
import { useTranslation } from 'react-i18next';
import {
  useAdminCategories,
  useSaveCategory,
  useToggleCategory,
  type AdminCategory,
} from '@/api/staff';
import { Dialog, DialogActions } from '@/components/staff/Dialog';
import { ResultBar } from '@/components/staff/Pagination';
import { QueryError } from '@/components/staff/QueryError';
import {
  PageHeader,
  SmallButton,
  Tag,
  tableClass,
  tdClass,
  thClass,
  rowClass,
  Panel,
} from '@/components/staff/controls';
import { PageToolbar, useFilterChips, type ToolbarFilter } from '@/features/lists/PageToolbar';
import { REPORT_KINDS, type ReportKind } from '@/api/complaints';
import { KindTag } from '@/features/cases/KindTag';
import { Checkbox } from '@/components/ui/Checkbox';
import { RadioGroup } from '@/components/ui/RadioGroup';
import { ErrorSummary, type SummaryError } from '@/components/ui/ErrorSummary';
import { TextField } from '@/components/ui/TextField';
import {
  CATEGORY_STATUSES,
  countCategories,
  filterCategories,
  type CategoryStatus,
} from '@/features/categories/filterCategories';
import { toast } from '@/components/staff/Toasts';
import { errorMessage, fieldErrorsFor } from '@/lib/errors';
import { formatNumber } from '@/lib/format';
import { isOneOf } from '@/lib/guards';

type Mode =
  | { kind: 'create'; parent: AdminCategory | null }
  | { kind: 'edit'; category: AdminCategory; parent: AdminCategory | null };

/** The API's field names, mapped to the form's field ids. */
const FIELDS: Record<string, string> = {
  nameEn: 'cat-name-en',
  nameAm: 'cat-name-am',
  sortOrder: 'cat-order',
};

function CategoryForm({ mode, onSaved }: { mode: Mode; onSaved: () => void }) {
  const { t } = useTranslation();
  const save = useSaveCategory();
  const existing = mode.kind === 'edit' ? mode.category : null;
  const [nameEn, setNameEn] = useState(existing?.name.en ?? '');
  const [nameAm, setNameAm] = useState(existing?.name.am ?? '');
  const [others, setOthers] = useState(otherNames(existing?.name));
  const [isSensitive, setIsSensitive] = useState(existing?.isSensitive ?? false);
  const [committeeByDefault, setCommitteeByDefault] = useState(
    existing?.committeeByDefault ?? false,
  );
  const [sortOrder, setSortOrder] = useState(String(existing?.sortOrder ?? 0));
  // A new top-level category chooses its form; a subcategory takes its parent's.
  const choosesKind = mode.kind === 'create' && !mode.parent;
  const [kind, setKind] = useState<ReportKind>('COMPLAINT');
  const [errors, setErrors] = useState<SummaryError[]>([]);

  const onSubmit = (event: FormEvent) => {
    event.preventDefault();
    const found: SummaryError[] = [];
    if (nameEn.trim().length < 2 || nameEn.trim().length > 120) {
      found.push({ id: 'cat-name-en', message: t('categories.nameError') });
    }
    if (nameAm.trim().length > 120)
      found.push({ id: 'cat-name-am', message: t('categories.nameAmError') });
    const order = Number(sortOrder);
    if (!/^\d{1,5}$/.test(sortOrder.trim()) || order > 10_000) {
      found.push({ id: 'cat-order', message: t('categories.orderError') });
    }
    setErrors(found);
    if (found.length > 0) return;

    const input = {
      nameEn: nameEn.trim(),
      nameAm: nameAm.trim() || null,
      nameI18n: namesForApi(others),
      isSensitive,
      committeeByDefault,
      sortOrder: order,
    };
    save.mutate(
      mode.kind === 'create'
        ? {
            mode: 'create',
            parentId: mode.parent?.id,
            ...(choosesKind ? { kind } : {}),
            ...input,
          }
        : { mode: 'update', id: mode.category.id, isActive: mode.category.isActive, ...input },
      {
        onSuccess: () => {
          toast.success(
            t(mode.kind === 'create' ? 'categories.added' : 'categories.saved', {
              name: input.nameEn,
            }),
          );
          onSaved();
        },
        onError: (error) =>
          setErrors(
            Object.entries(fieldErrorsFor(error, FIELDS).byField).map(([id, message]) => ({
              id,
              message: message ?? '',
            })),
          ),
      },
    );
  };

  const fieldError = (id: string) => errors.find((e) => e.id === id)?.message;
  const failure = save.error
    ? (fieldErrorsFor(save.error, FIELDS).rest[0] ??
      (errors.length > 0 ? undefined : errorMessage(t, save.error)))
    : undefined;

  return (
    <form noValidate onSubmit={onSubmit}>
      <ErrorSummary errors={errors} message={errors.length === 0 ? failure : undefined} />
      {mode.parent && (
        <p className="text-ink-muted mb-4">
          {t('categories.under', { name: mode.parent.name.en })}
        </p>
      )}
      {choosesKind && (
        <RadioGroup
          id="cat-kind"
          label={t('categories.kind')}
          labelSize="normal"
          options={REPORT_KINDS.map((value) => ({
            value,
            label: t(`categories.kindOption.${value}`),
          }))}
          value={kind}
          onChange={(value) => isOneOf(REPORT_KINDS, value) && setKind(value)}
        />
      )}
      <TextField
        id="cat-name-en"
        label={t('categories.nameEn')}
        value={nameEn}
        onChange={setNameEn}
        error={fieldError('cat-name-en')}
      />
      <TextField
        id="cat-name-am"
        label={t('categories.nameAm')}
        hint={t('categories.nameAmHint')}
        optional
        value={nameAm}
        onChange={setNameAm}
        error={fieldError('cat-name-am')}
      />
      <OtherLanguageNames idPrefix="cat" value={others} onChange={setOthers} />
      <TextField
        id="cat-order"
        label={t('categories.order')}
        hint={t('categories.orderHint')}
        value={sortOrder}
        onChange={setSortOrder}
        inputMode="numeric"
        width="short"
        error={fieldError('cat-order')}
      />
      <Checkbox
        id="cat-sensitive"
        label={t('categories.sensitiveLabel')}
        checked={isSensitive}
        onChange={setIsSensitive}
      />
      <Checkbox
        id="cat-committee"
        label={t('categories.committeeLabel')}
        checked={committeeByDefault}
        onChange={setCommitteeByDefault}
      />
      {existing && (
        <p className="text-ink-muted -mt-4 mb-6 text-sm">
          {t('categories.code', { code: existing.code })}
        </p>
      )}
      <DialogActions>
        <SmallButton type="submit" variant="primary" isDisabled={save.isPending}>
          {mode.kind === 'create' ? t('categories.add') : t('categories.save')}
        </SmallButton>
      </DialogActions>
    </form>
  );
}

function Row({
  category,
  parent,
  onEdit,
  onAddChild,
}: {
  category: AdminCategory;
  parent: AdminCategory | null;
  onEdit: () => void;
  onAddChild?: () => void;
}) {
  const { t, i18n } = useTranslation();
  const toggle = useToggleCategory();
  const hiddenByParent = parent !== null && !parent.isActive;
  return (
    <tr className={`${rowClass} ${category.isActive && !hiddenByParent ? '' : 'text-ink-muted'}`}>
      <td className={`${tdClass} ${parent ? 'pl-8' : 'font-semibold'}`}>
        <span className="block">{category.name.en}</span>
        <span className="text-ink-muted block text-sm font-normal" lang="am">
          {category.name.am ?? t('categories.noAmharic')}
        </span>
      </td>
      <td className={tdClass}>
        <span className="flex flex-wrap gap-1">
          {category.isActive ? (
            <Tag tone="success">{t('categories.shown')}</Tag>
          ) : (
            <Tag>{t('categories.hidden')}</Tag>
          )}
          {!parent && <KindTag kind={category.kind} />}
          {hiddenByParent && category.isActive && <Tag>{t('categories.hiddenByParent')}</Tag>}
          {category.isSensitive && <Tag tone="danger">{t('complaints.sensitive')}</Tag>}
          {category.committeeByDefault && <Tag>{t('committee.committee')}</Tag>}
        </span>
      </td>
      <td className={`${tdClass} text-right tabular-nums`}>
        {formatNumber(category.complaintCount, i18n.language)}
      </td>
      <td className={`${tdClass} text-right tabular-nums`}>{category.sortOrder}</td>
      <td className={`${tdClass} text-right whitespace-nowrap`}>
        <SmallButton
          variant="quiet"
          aria-label={`${t('categories.edit')} ${category.name.en}`}
          onPress={onEdit}
        >
          {t('categories.edit')}
        </SmallButton>
        {onAddChild && (
          <SmallButton
            variant="quiet"
            aria-label={`${t('categories.addSub')} ${category.name.en}`}
            onPress={onAddChild}
          >
            {t('categories.addSub')}
          </SmallButton>
        )}
        <SmallButton
          variant="quiet"
          isDisabled={toggle.isPending}
          aria-label={`${category.isActive ? t('categories.hide') : t('categories.show')} ${category.name.en}`}
          onPress={() =>
            toggle.mutate(
              { id: category.id, isActive: !category.isActive },
              {
                onSuccess: () =>
                  toast.success(
                    t(category.isActive ? 'categories.hiddenDone' : 'categories.shownDone', {
                      name: category.name.en,
                    }),
                  ),
                onError: (error) => toast.error(errorMessage(t, error)),
              },
            )
          }
        >
          {category.isActive ? t('categories.hide') : t('categories.show')}
        </SmallButton>
      </td>
    </tr>
  );
}

const STATUS_LABELS = {
  shown: 'categories.shown',
  hidden: 'categories.hidden',
  sensitive: 'categories.sensitive',
} as const satisfies Record<CategoryStatus, string>;

export function CategoriesPage() {
  const { t, i18n } = useTranslation();
  const categories = useAdminCategories();
  const [mode, setMode] = useState<Mode | null>(null);
  // The whole tree is loaded at once (a few dozen rows), so search and filter run in the browser,
  // as you type.
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState<CategoryStatus | ''>('');
  const all = categories.data ? filterCategories(categories.data, '', '') : [];
  const groups = categories.data ? filterCategories(categories.data, search, status) : [];
  const filtering = Boolean(search.trim()) || Boolean(status);
  const toolbarFilters: ToolbarFilter[] = [
    {
      kind: 'select',
      id: 'status',
      label: t('categories.status'),
      allLabel: t('lists.all'),
      value: status,
      onChange: (value) => setStatus(isOneOf(CATEGORY_STATUSES, value) ? value : ''),
      options: CATEGORY_STATUSES.map((value) => ({ value, label: t(STATUS_LABELS[value]) })),
    },
  ];
  const chips = useFilterChips(toolbarFilters, { value: search, onRemove: () => setSearch('') });

  return (
    <>
      <PageHeader
        eyebrow={t('pageGroups.administration')}
        title={t('categories.title')}
        description={t('categories.lead')}
        actions={
          <SmallButton
            variant="primary"
            icon="plus"
            onPress={() => setMode({ kind: 'create', parent: null })}
          >
            {t('categories.addTop')}
          </SmallButton>
        }
      />
      <p className="bg-surface-muted text-ink-muted mb-6 max-w-3xl rounded-[var(--radius-control)] px-4 py-3 text-base">
        {t('categories.howItWorks')}
      </p>

      <Panel label={t('categories.title')}>
        <PageToolbar
          search={{
            label: t('categories.search'),
            placeholder: t('categories.searchPlaceholder'),
            value: search,
            onChange: setSearch,
          }}
          filters={toolbarFilters}
        />

        {categories.data && filtering && (
          <ResultBar
            summary={
              groups.length === 0
                ? t('categories.noneFound')
                : t('categories.showing', {
                    shown: formatNumber(countCategories(groups), i18n.language),
                    total: formatNumber(countCategories(all), i18n.language),
                    count: countCategories(all),
                  })
            }
            onClear={() => {
              setSearch('');
              setStatus('');
            }}
            chips={chips}
          />
        )}
        {categories.isPending && <p>{t('common.loading')}</p>}
        {categories.isError && (
          <QueryError error={categories.error} onRetry={() => void categories.refetch()} />
        )}
        {groups.length > 0 && (
          <div className="relative overflow-x-auto">
            <table className={`${tableClass} min-w-[48rem]`}>
              <thead>
                <tr>
                  <th className={thClass}>{t('categories.name')}</th>
                  <th className={thClass}>{t('categories.status')}</th>
                  <th className={`${thClass} text-right`}>{t('categories.complaints')}</th>
                  <th className={`${thClass} text-right`}>{t('categories.order')}</th>
                  <th className={thClass}>
                    <span className="sr-only">{t('users.actions')}</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {groups.map(({ category, children }) => (
                  <Fragment key={category.id}>
                    <Row
                      category={category}
                      parent={null}
                      onEdit={() => setMode({ kind: 'edit', category, parent: null })}
                      onAddChild={() => setMode({ kind: 'create', parent: category })}
                    />
                    {children.map((child) => (
                      <Row
                        key={child.id}
                        category={child}
                        parent={category}
                        onEdit={() => setMode({ kind: 'edit', category: child, parent: category })}
                      />
                    ))}
                  </Fragment>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Panel>

      <Dialog
        title={
          mode?.kind === 'edit'
            ? t('categories.editTitle')
            : mode?.parent
              ? t('categories.addSubTitle')
              : t('categories.addTopTitle')
        }
        isOpen={mode !== null}
        onOpenChange={(open) => !open && setMode(null)}
      >
        {mode && <CategoryForm mode={mode} onSaved={() => setMode(null)} />}
      </Dialog>
    </>
  );
}
