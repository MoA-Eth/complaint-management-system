import { useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { ApiError } from '@/api/client';
import { useAdminWorkUnits, useSaveWorkUnit, type AdminWorkUnit } from '@/api/staff';
import { Dialog } from '@/components/staff/Dialog';
import { ResultBar } from '@/components/staff/Pagination';
import { QueryError } from '@/components/staff/QueryError';
import {
  FilterSelect,
  PageHeader,
  SearchInput,
  SmallButton,
  Tag,
  tableClass,
  tdClass,
  thClass,
  rowClass,
} from '@/components/staff/controls';
import { ErrorSummary, type SummaryError } from '@/components/ui/ErrorSummary';
import { TextField } from '@/components/ui/TextField';
import { formatNumber } from '@/lib/format';
import { isOneOf } from '@/lib/guards';

const STATUSES = ['shown', 'hidden'] as const;
type Status = (typeof STATUSES)[number];

/** Names in either language and the code, ignoring case. */
export function filterWorkUnits(units: AdminWorkUnit[], search: string, status: Status | '') {
  const needle = search.trim().toLowerCase();
  return units.filter(
    (unit) =>
      (!status || unit.isActive === (status === 'shown')) &&
      (!needle ||
        [unit.name.en, unit.name.am ?? '', unit.code].some((text) =>
          text.toLowerCase().includes(needle),
        )),
  );
}

function WorkUnitForm({ unit, onSaved }: { unit: AdminWorkUnit | null; onSaved: () => void }) {
  const { t } = useTranslation();
  const save = useSaveWorkUnit();
  const [nameEn, setNameEn] = useState(unit?.name.en ?? '');
  const [nameAm, setNameAm] = useState(unit?.name.am ?? '');
  const [sortOrder, setSortOrder] = useState(String(unit?.sortOrder ?? 100));
  const [errors, setErrors] = useState<SummaryError[]>([]);

  const onSubmit = (event: FormEvent) => {
    event.preventDefault();
    const found: SummaryError[] = [];
    const en = nameEn.trim();
    if (en.length < 2 || en.length > 150)
      found.push({ id: 'wu-name-en', message: t('workUnits.nameError') });
    if (nameAm.trim().length > 150)
      found.push({ id: 'wu-name-am', message: t('workUnits.nameAmError') });
    const order = Number(sortOrder);
    if (!/^\d{1,5}$/.test(sortOrder.trim()) || order > 10_000)
      found.push({ id: 'wu-order', message: t('categories.orderError') });
    setErrors(found);
    if (found.length > 0) return;

    const input = { nameEn: en, nameAm: nameAm.trim() || null, sortOrder: order };
    save.mutate(unit ? { mode: 'update', id: unit.id, ...input } : { mode: 'create', ...input }, {
      onSuccess: onSaved,
    });
  };

  const fieldError = (id: string) => errors.find((e) => e.id === id)?.message;
  const failure =
    save.error instanceof ApiError && save.error.code === 'VALIDATION_FAILED'
      ? Object.values(save.error.fieldErrors).flat()[0]
      : save.error
        ? t('common.serverError')
        : undefined;

  return (
    <form noValidate onSubmit={onSubmit}>
      <ErrorSummary errors={errors} message={errors.length === 0 ? failure : undefined} />
      <TextField
        id="wu-name-en"
        label={t('categories.nameEn')}
        value={nameEn}
        onChange={setNameEn}
        error={fieldError('wu-name-en')}
      />
      <TextField
        id="wu-name-am"
        label={t('categories.nameAm')}
        hint={t('categories.nameAmHint')}
        optional
        value={nameAm}
        onChange={setNameAm}
        error={fieldError('wu-name-am')}
      />
      <TextField
        id="wu-order"
        label={t('categories.order')}
        hint={t('categories.orderHint')}
        value={sortOrder}
        onChange={setSortOrder}
        inputMode="numeric"
        width="short"
        error={fieldError('wu-order')}
      />
      {unit && (
        <p className="text-ink-muted -mt-2 mb-6 text-sm">
          {t('categories.code', { code: unit.code })}
        </p>
      )}
      <SmallButton type="submit" variant="primary" isDisabled={save.isPending}>
        {unit ? t('categories.save') : t('categories.add')}
      </SmallButton>
    </form>
  );
}

function Row({ unit, onEdit }: { unit: AdminWorkUnit; onEdit: () => void }) {
  const { t, i18n } = useTranslation();
  const save = useSaveWorkUnit();
  return (
    <tr className={`${rowClass} ${unit.isActive ? '' : 'text-ink-muted'}`}>
      <td className={tdClass}>
        <span className="block font-semibold">{unit.name.en}</span>
        <span className="text-ink-muted block text-sm" lang="am">
          {unit.name.am ?? t('categories.noAmharic')}
        </span>
      </td>
      <td className={tdClass}>
        {unit.isActive ? (
          <Tag tone="success">{t('categories.shown')}</Tag>
        ) : (
          <Tag>{t('categories.hidden')}</Tag>
        )}
      </td>
      <td className={`${tdClass} text-right tabular-nums`}>
        {formatNumber(unit.reportCount, i18n.language)}
      </td>
      <td className={`${tdClass} text-right tabular-nums`}>{unit.sortOrder}</td>
      <td className={`${tdClass} text-right whitespace-nowrap`}>
        <SmallButton
          variant="quiet"
          aria-label={`${t('categories.edit')} ${unit.name.en}`}
          onPress={onEdit}
        >
          {t('categories.edit')}
        </SmallButton>
        <SmallButton
          variant="quiet"
          isDisabled={save.isPending}
          aria-label={`${unit.isActive ? t('categories.hide') : t('categories.show')} ${unit.name.en}`}
          onPress={() => save.mutate({ mode: 'update', id: unit.id, isActive: !unit.isActive })}
        >
          {unit.isActive ? t('categories.hide') : t('categories.show')}
        </SmallButton>
      </td>
    </tr>
  );
}

/** Settings: the work units people choose from on the tip-off form (questions 2 and 5). */
export function WorkUnitsPage() {
  const { t, i18n } = useTranslation();
  const units = useAdminWorkUnits();
  // null = closed; 'new' = adding; otherwise the unit being changed.
  const [editing, setEditing] = useState<AdminWorkUnit | 'new' | null>(null);
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState<Status | ''>('');
  const all = units.data ?? [];
  const shown = filterWorkUnits(all, search, status);
  const filtering = Boolean(search.trim()) || Boolean(status);

  return (
    <>
      <PageHeader
        title={t('workUnits.title')}
        description={t('workUnits.lead')}
        actions={
          <SmallButton variant="primary" icon="plus" onPress={() => setEditing('new')}>
            {t('workUnits.add')}
          </SmallButton>
        }
      />
      <p className="bg-surface-muted text-ink-muted mb-6 max-w-3xl rounded-[var(--radius-control)] px-4 py-3 text-base">
        {t('workUnits.howItWorks')}
      </p>

      <search>
        <form
          onSubmit={(event) => event.preventDefault()}
          className="bg-surface-muted border-line-soft mb-6 grid gap-3 rounded-[var(--radius-control)] border p-4 sm:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]"
        >
          <SearchInput
            label={t('categories.search')}
            placeholder={t('categories.searchPlaceholder')}
            value={search}
            onChange={setSearch}
          />
          <FilterSelect
            label={t('categories.status')}
            allLabel={t('lists.all')}
            value={status}
            onChange={(value) => setStatus(isOneOf(STATUSES, value) ? value : '')}
            options={STATUSES.map((value) => ({ value, label: t(`categories.${value}`) }))}
          />
        </form>
      </search>

      {units.data && filtering && (
        <ResultBar
          summary={
            shown.length === 0
              ? t('workUnits.noneFound')
              : t('workUnits.showing', {
                  shown: formatNumber(shown.length, i18n.language),
                  total: formatNumber(all.length, i18n.language),
                  count: all.length,
                })
          }
          onClear={() => {
            setSearch('');
            setStatus('');
          }}
        />
      )}
      {units.isPending && <p>{t('common.loading')}</p>}
      {units.isError && <QueryError error={units.error} onRetry={() => void units.refetch()} />}
      {shown.length > 0 && (
        <div className="relative overflow-x-auto">
          <table className={`${tableClass} min-w-[44rem]`}>
            <thead>
              <tr>
                <th className={thClass}>{t('categories.name')}</th>
                <th className={thClass}>{t('categories.status')}</th>
                <th className={`${thClass} text-right`}>{t('workUnits.reports')}</th>
                <th className={`${thClass} text-right`}>{t('categories.order')}</th>
                <th className={thClass}>
                  <span className="sr-only">{t('users.actions')}</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {shown.map((unit) => (
                <Row key={unit.id} unit={unit} onEdit={() => setEditing(unit)} />
              ))}
            </tbody>
          </table>
        </div>
      )}

      <Dialog
        title={editing === 'new' ? t('workUnits.addTitle') : t('workUnits.editTitle')}
        isOpen={editing !== null}
        onOpenChange={(open) => !open && setEditing(null)}
      >
        {editing !== null && (
          <WorkUnitForm
            unit={editing === 'new' ? null : editing}
            onSaved={() => setEditing(null)}
          />
        )}
      </Dialog>
    </>
  );
}
