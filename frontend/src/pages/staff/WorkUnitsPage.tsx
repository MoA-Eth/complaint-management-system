import { useMemo, useState, type FormEvent } from 'react';
import { namesForApi, OtherLanguageNames, otherNames } from '@/features/i18n/OtherLanguageNames';
import { useTranslation } from 'react-i18next';
import {
  WORK_UNIT_LEVELS,
  useAdminWorkUnits,
  useSaveWorkUnit,
  type AdminWorkUnit,
  type WorkUnitLevel,
} from '@/api/staff';
import { Dialog, DialogActions } from '@/components/staff/Dialog';
import { ResultBar } from '@/components/staff/Pagination';
import { QueryError } from '@/components/staff/QueryError';
import {
  PageHeader,
  Panel,
  SmallButton,
  Tag,
  rowClass,
  tableClass,
  tdClass,
  thClass,
} from '@/components/staff/controls';
import { toast } from '@/components/staff/Toasts';
import { ErrorSummary, type SummaryError } from '@/components/ui/ErrorSummary';
import { Select } from '@/components/ui/Select';
import { TextField } from '@/components/ui/TextField';
import { PageToolbar } from '@/features/lists/PageToolbar';
import { errorMessage, fieldErrorsFor } from '@/lib/errors';
import { formatNumber } from '@/lib/format';
import { isOneOf } from '@/lib/guards';

/** A unit with its depth in the tree, in display order (parents before their children). */
interface TreeRow {
  unit: AdminWorkUnit;
  depth: number;
  /** Names from the top of the structure down to the parent, for search and the parent picker. */
  path: string[];
}

export function flattenTree(units: AdminWorkUnit[]): TreeRow[] {
  const ids = new Set(units.map((u) => u.id));
  const childrenOf = new Map<string | null, AdminWorkUnit[]>();
  for (const unit of units) {
    // A unit whose parent is missing is shown at the top rather than lost.
    const key = unit.parentId && ids.has(unit.parentId) ? unit.parentId : null;
    childrenOf.set(key, [...(childrenOf.get(key) ?? []), unit]);
  }
  const rows: TreeRow[] = [];
  const seen = new Set<string>();
  const walk = (parentId: string | null, depth: number, path: string[]) => {
    for (const unit of childrenOf.get(parentId) ?? []) {
      if (seen.has(unit.id)) continue;
      seen.add(unit.id);
      rows.push({ unit, depth, path });
      walk(unit.id, depth + 1, [...path, unit.name.en]);
    }
  };
  walk(null, 0, []);
  return rows;
}

/** The unit and everything below it: places it cannot be moved under. */
function descendantsOf(id: string, units: AdminWorkUnit[]): Set<string> {
  const found = new Set([id]);
  let grew = true;
  while (grew) {
    grew = false;
    for (const unit of units) {
      if (unit.parentId && found.has(unit.parentId) && !found.has(unit.id)) {
        found.add(unit.id);
        grew = true;
      }
    }
  }
  return found;
}

const TOP = '__top__';

/** The API's field names, mapped to the form's field ids. */
const FIELDS: Record<string, string> = {
  nameEn: 'unit-name-en',
  nameAm: 'unit-name-am',
  level: 'unit-level',
  parentId: 'unit-parent',
  sortOrder: 'unit-order',
};

type Mode =
  { kind: 'create'; parent: AdminWorkUnit | null } | { kind: 'edit'; unit: AdminWorkUnit };

function nextLevel(level: WorkUnitLevel | undefined): WorkUnitLevel {
  if (!level) return 'DIRECTORATE';
  const i = WORK_UNIT_LEVELS.indexOf(level);
  return WORK_UNIT_LEVELS[Math.min(i + 1, WORK_UNIT_LEVELS.length - 1)];
}

function UnitForm({
  mode,
  rows,
  units,
  onSaved,
}: {
  mode: Mode;
  rows: TreeRow[];
  units: AdminWorkUnit[];
  onSaved: () => void;
}) {
  const { t } = useTranslation();
  const save = useSaveWorkUnit();
  const existing = mode.kind === 'edit' ? mode.unit : null;
  const startParent = existing
    ? existing.parentId
    : (mode.kind === 'create' && mode.parent?.id) || null;
  const [nameEn, setNameEn] = useState(existing?.name.en ?? '');
  const [nameAm, setNameAm] = useState(existing?.name.am ?? '');
  const [others, setOthers] = useState(otherNames(existing?.name));
  const [level, setLevel] = useState<WorkUnitLevel>(
    existing?.level ?? nextLevel(mode.kind === 'create' ? mode.parent?.level : undefined),
  );
  const [parent, setParent] = useState<string>(startParent ?? TOP);
  const [sortOrder, setSortOrder] = useState(String(existing?.sortOrder ?? 0));
  const [errors, setErrors] = useState<SummaryError[]>([]);

  // A unit cannot go under itself or a unit below it; hidden units are not offered as new parents.
  const blocked = existing ? descendantsOf(existing.id, units) : new Set<string>();
  const parentOptions = [
    { value: TOP, label: t('workUnits.topLevel') },
    ...rows
      .filter(
        (row) => !blocked.has(row.unit.id) && (row.unit.isActive || row.unit.id === startParent),
      )
      .map((row) => ({
        value: row.unit.id,
        label: `${'— '.repeat(row.depth)}${row.unit.name.en}`,
      })),
  ];

  const onSubmit = (event: FormEvent) => {
    event.preventDefault();
    const found: SummaryError[] = [];
    if (nameEn.trim().length < 2 || nameEn.trim().length > 150) {
      found.push({ id: 'unit-name-en', message: t('workUnits.nameError') });
    }
    if (nameAm.trim().length > 150) {
      found.push({ id: 'unit-name-am', message: t('workUnits.nameAmError') });
    }
    const order = Number(sortOrder);
    if (!/^\d{1,5}$/.test(sortOrder.trim()) || order > 10_000) {
      found.push({ id: 'unit-order', message: t('workUnits.orderError') });
    }
    setErrors(found);
    if (found.length > 0) return;

    const input = {
      nameEn: nameEn.trim(),
      nameAm: nameAm.trim() || null,
      nameI18n: namesForApi(others),
      level,
      parentId: parent === TOP ? null : parent,
      sortOrder: order,
    };
    save.mutate(
      mode.kind === 'create'
        ? { mode: 'create', ...input }
        : { mode: 'update', id: mode.unit.id, ...input },
      {
        onSuccess: () => {
          toast.success(
            t(mode.kind === 'create' ? 'workUnits.added' : 'workUnits.saved', {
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
      <TextField
        id="unit-name-en"
        label={t('workUnits.nameEn')}
        value={nameEn}
        onChange={setNameEn}
        error={fieldError('unit-name-en')}
      />
      <TextField
        id="unit-name-am"
        label={t('workUnits.nameAm')}
        hint={t('workUnits.nameAmHint')}
        optional
        value={nameAm}
        onChange={setNameAm}
        error={fieldError('unit-name-am')}
      />
      <OtherLanguageNames idPrefix="unit" value={others} onChange={setOthers} />
      <Select
        id="unit-level"
        label={t('workUnits.level')}
        placeholder={t('workUnits.level')}
        options={WORK_UNIT_LEVELS.map((value) => ({
          value,
          label: t(`workUnits.levels.${value}`),
        }))}
        value={level}
        onChange={(value) => isOneOf(WORK_UNIT_LEVELS, value) && setLevel(value)}
        error={fieldError('unit-level')}
      />
      <Select
        id="unit-parent"
        label={t('workUnits.parent')}
        placeholder={t('workUnits.topLevel')}
        options={parentOptions}
        value={parent}
        onChange={setParent}
        error={fieldError('unit-parent')}
      />
      <TextField
        id="unit-order"
        label={t('workUnits.order')}
        hint={t('workUnits.orderHint')}
        value={sortOrder}
        onChange={setSortOrder}
        inputMode="numeric"
        width="short"
        error={fieldError('unit-order')}
      />
      {existing && (
        <p className="text-ink-muted -mt-2 mb-6 text-sm">
          {t('workUnits.code', { code: existing.code })}
        </p>
      )}
      <DialogActions>
        <SmallButton type="submit" variant="primary" isDisabled={save.isPending}>
          {mode.kind === 'create' ? t('workUnits.add') : t('workUnits.save')}
        </SmallButton>
      </DialogActions>
    </form>
  );
}

function Row({
  row,
  hiddenAbove,
  onEdit,
  onAddChild,
}: {
  row: TreeRow;
  hiddenAbove: boolean;
  onEdit: () => void;
  onAddChild: () => void;
}) {
  const { t, i18n } = useTranslation();
  const save = useSaveWorkUnit();
  const { unit, depth } = row;
  const toggle = () =>
    save.mutate(
      { mode: 'update', id: unit.id, isActive: !unit.isActive },
      {
        onSuccess: () =>
          toast.success(
            t(unit.isActive ? 'workUnits.hiddenDone' : 'workUnits.shownDone', {
              name: unit.name.en,
            }),
          ),
        onError: (error) => {
          const field = fieldErrorsFor(error, { isActive: 'active' }).byField.active;
          toast.error(field ?? errorMessage(t, error));
        },
      },
    );
  const indent = `${depth * 1.5}rem`;
  return (
    <tr className={`${rowClass} ${unit.isActive && !hiddenAbove ? '' : 'text-ink-muted'}`}>
      {/* The indent shows the unit's place in the tree; it sits on each line, not on a wrapper,
          so the cell's text stays close enough for the accessibility check to find. */}
      <td className={tdClass}>
        <span
          className={`block ${depth === 0 ? 'font-semibold' : ''}`}
          style={{ paddingInlineStart: indent }}
        >
          {depth > 0 && (
            <span aria-hidden className="text-ink-muted mr-1">
              └
            </span>
          )}
          {unit.name.en}
        </span>
        <span
          className="text-ink-muted block text-sm"
          lang="am"
          style={{ paddingInlineStart: indent }}
        >
          {unit.name.am ?? t('workUnits.noAmharic')}
        </span>
      </td>
      <td className={tdClass}>
        <Tag>{t(`workUnits.levels.${unit.level}`)}</Tag>
      </td>
      <td className={tdClass}>
        <span className="flex flex-wrap gap-1">
          {unit.isActive ? (
            <Tag tone="success" hint={t('hints.unitShown')}>
              {t('workUnits.shown')}
            </Tag>
          ) : (
            <Tag hint={t('hints.unitHidden')}>{t('workUnits.hidden')}</Tag>
          )}
          {hiddenAbove && unit.isActive && (
            <Tag hint={t('hints.unitHiddenAbove')}>{t('workUnits.hiddenAbove')}</Tag>
          )}
        </span>
      </td>
      <td className={`${tdClass} text-right tabular-nums`}>
        {formatNumber(unit.reportCount, i18n.language)}
      </td>
      <td className={`${tdClass} text-right tabular-nums`}>{unit.sortOrder}</td>
      <td className={`${tdClass} text-right whitespace-nowrap`}>
        <SmallButton
          variant="quiet"
          aria-label={`${t('workUnits.edit')} ${unit.name.en}`}
          onPress={onEdit}
        >
          {t('workUnits.edit')}
        </SmallButton>
        {unit.isActive && (
          <SmallButton
            variant="quiet"
            aria-label={`${t('workUnits.addBelow')} ${unit.name.en}`}
            onPress={onAddChild}
          >
            {t('workUnits.addBelow')}
          </SmallButton>
        )}
        <SmallButton
          variant="quiet"
          isDisabled={save.isPending}
          aria-label={`${unit.isActive ? t('workUnits.hide') : t('workUnits.show')} ${unit.name.en}`}
          onPress={toggle}
        >
          {unit.isActive ? t('workUnits.hide') : t('workUnits.show')}
        </SmallButton>
      </td>
    </tr>
  );
}

const fold = (text: string) => text.normalize('NFKC').toLocaleLowerCase();

export function WorkUnitsPage() {
  const { t, i18n } = useTranslation();
  const units = useAdminWorkUnits();
  const [mode, setMode] = useState<Mode | null>(null);
  const [search, setSearch] = useState('');
  const rows = useMemo(() => flattenTree(units.data ?? []), [units.data]);
  const byId = useMemo(() => new Map((units.data ?? []).map((u) => [u.id, u])), [units.data]);

  // Whether a hidden unit sits somewhere above this one.
  const hiddenAbove = (unit: AdminWorkUnit) => {
    const seen = new Set<string>();
    for (let at = unit.parentId; at && !seen.has(at); at = byId.get(at)?.parentId ?? null) {
      seen.add(at);
      if (byId.get(at)?.isActive === false) return true;
    }
    return false;
  };

  // Search keeps a match's parents in view, so it is always shown in context.
  const q = fold(search.trim());
  const visible = useMemo(() => {
    if (!q) return rows;
    const matchIds = new Set(
      rows
        .filter(({ unit }) =>
          [unit.name.en, unit.name.am ?? '', unit.code].some((text) => fold(text).includes(q)),
        )
        .map(({ unit }) => unit.id),
    );
    const keep = new Set(matchIds);
    for (const id of matchIds) {
      for (let at = byId.get(id)?.parentId; at && !keep.has(at); at = byId.get(at)?.parentId) {
        keep.add(at);
      }
    }
    return rows.filter(({ unit }) => keep.has(unit.id));
  }, [rows, q, byId]);

  return (
    <>
      <PageHeader
        eyebrow={t('pageGroups.administration')}
        title={t('workUnits.title')}
        description={t('workUnits.lead')}
        actions={
          <SmallButton
            variant="primary"
            icon="plus"
            onPress={() => setMode({ kind: 'create', parent: null })}
          >
            {t('workUnits.addTop')}
          </SmallButton>
        }
      />
      <p className="bg-surface-muted text-ink-muted mb-6 max-w-3xl rounded-[var(--radius-control)] px-4 py-3 text-base">
        {t('workUnits.howItWorks')}
      </p>

      <Panel label={t('workUnits.title')}>
        <PageToolbar
          search={{
            label: t('workUnits.search'),
            placeholder: t('workUnits.searchPlaceholder'),
            value: search,
            onChange: setSearch,
          }}
        />
        {units.data && q && (
          <ResultBar
            summary={
              visible.length === 0
                ? t('workUnits.noneFound')
                : t('workUnits.showing', {
                    shown: formatNumber(visible.length, i18n.language),
                    total: formatNumber(rows.length, i18n.language),
                    count: rows.length,
                  })
            }
            onClear={() => setSearch('')}
          />
        )}
        {units.isPending && <p>{t('common.loading')}</p>}
        {units.isError && <QueryError error={units.error} onRetry={() => void units.refetch()} />}
        {visible.length > 0 && (
          <div className="relative overflow-x-auto">
            <table className={`${tableClass} min-w-[52rem]`}>
              <thead>
                <tr>
                  <th className={thClass}>{t('workUnits.name')}</th>
                  <th className={thClass}>{t('workUnits.level')}</th>
                  <th className={thClass}>{t('workUnits.status')}</th>
                  <th className={`${thClass} text-right`}>{t('workUnits.reports')}</th>
                  <th className={`${thClass} text-right`}>{t('workUnits.order')}</th>
                  <th className={thClass}>
                    <span className="sr-only">{t('users.actions')}</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {visible.map((row) => (
                  <Row
                    key={row.unit.id}
                    row={row}
                    hiddenAbove={hiddenAbove(row.unit)}
                    onEdit={() => setMode({ kind: 'edit', unit: row.unit })}
                    onAddChild={() => setMode({ kind: 'create', parent: row.unit })}
                  />
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Panel>

      <Dialog
        title={
          mode?.kind === 'edit'
            ? t('workUnits.editTitle')
            : mode?.parent
              ? t('workUnits.addBelowTitle', { name: mode.parent.name.en })
              : t('workUnits.addTopTitle')
        }
        isOpen={mode !== null}
        onOpenChange={(open) => !open && setMode(null)}
      >
        {mode && (
          <UnitForm
            mode={mode}
            rows={rows}
            units={units.data ?? []}
            onSaved={() => setMode(null)}
          />
        )}
      </Dialog>
    </>
  );
}
