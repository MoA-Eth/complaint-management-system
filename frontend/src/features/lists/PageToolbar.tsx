import { createContext, useContext, useLayoutEffect, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import {
  Button as AriaButton,
  Dialog,
  DialogTrigger,
  Heading,
  Input,
  Label,
  ListBox,
  ListBoxItem,
  Popover,
  SearchField,
  Select,
} from 'react-aria-components';
import { DateInput, FilterSelect, SmallButton, type Option } from '@/components/staff/controls';
import { Icon } from '@/components/staff/Icon';
import { fieldStates } from '@/components/ui/fieldStyles';
import { formatCalendarDate } from '@/lib/format';

/**
 * A list page's search and filters, shown above its table. While a page shows its own search, the
 * staff top bar's complaint search steps aside.
 */
export interface ToolbarSlot {
  element: HTMLElement | null;
  /** Called by a page's toolbar while it is shown; returns the function that releases it. */
  claim: (replacesSearch: boolean) => () => void;
}

export const ToolbarSlotContext = createContext<ToolbarSlot | null>(null);

export type ToolbarFilter =
  | {
      kind: 'select';
      id: string;
      label: string;
      value: string;
      options: Option[];
      allLabel: string;
      onChange: (value: string) => void;
    }
  | { kind: 'date'; id: string; label: string; value: string; onChange: (value: string) => void };

export interface ToolbarSearch {
  label: string;
  placeholder: string;
  value: string;
  onChange: (value: string) => void;
  /** Lists searched on the server search on Enter; lists filtered in the browser leave it out. */
  onSubmit?: () => void;
}

export interface FilterChip {
  key: string;
  label: string;
  onRemove: () => void;
}

/** The active filters (and applied search) as removable chips for the line above the list. */
export function useFilterChips(
  filters: ToolbarFilter[],
  search?: { value: string; onRemove: () => void },
): FilterChip[] {
  const { t, i18n } = useTranslation();
  const chips: FilterChip[] = [];
  if (search?.value.trim()) {
    chips.push({
      key: 'q',
      label: t('lists.searchChip', { q: search.value.trim() }),
      onRemove: search.onRemove,
    });
  }
  for (const filter of filters) {
    if (!filter.value) continue;
    const shown =
      filter.kind === 'select'
        ? (filter.options.find((o) => o.value === filter.value)?.label ?? filter.value)
        : formatCalendarDate(filter.value, i18n.language);
    chips.push({
      key: filter.id,
      label: `${filter.label}: ${shown}`,
      onRemove: () => filter.onChange(''),
    });
  }
  return chips;
}

type SelectFilter = Extract<ToolbarFilter, { kind: 'select' }>;

export function PageToolbar({
  search,
  filters = [],
  pinned,
}: {
  /** Leave out to keep the top bar's own complaint search, adding only the filter button. */
  search?: ToolbarSearch;
  filters?: ToolbarFilter[];
  /** Ids of select filters shown as their own dropdowns, in this order; the rest go under
   * "More filters". By default the first four choice filters. */
  pinned?: string[];
}) {
  const { t } = useTranslation();
  const slot = useContext(ToolbarSlotContext);
  const claim = slot?.claim;
  const hasSearch = search !== undefined;
  useLayoutEffect(() => claim?.(hasSearch), [claim, hasSearch]);
  // In the order the page pins them.
  const pins =
    pinned ??
    filters
      .filter((filter) => filter.kind === 'select')
      .slice(0, 4)
      .map((filter) => filter.id);
  const shown = pins.flatMap((id) =>
    filters.filter(
      (filter): filter is SelectFilter => filter.kind === 'select' && filter.id === id,
    ),
  );
  const rest = filters.filter((filter) => !shown.some((pin) => pin.id === filter.id));
  const content = (
    <>
      {search && (
        <SearchField
          value={search.value}
          onChange={search.onChange}
          onSubmit={() => search.onSubmit?.()}
          className="min-w-0 flex-[1_1_16rem]"
        >
          <Label className="sr-only">{search.label}</Label>
          <div className="relative">
            <Icon
              name="search"
              className="text-ink-muted pointer-events-none absolute top-2.5 left-3 size-5"
            />
            <Input
              placeholder={search.placeholder}
              className={`block h-10 w-full pr-3 pl-10 text-base ${fieldStates(false)} [&::-webkit-search-cancel-button]:hidden`}
            />
          </div>
        </SearchField>
      )}
      {shown.map((filter) => (
        <FilterMenu key={filter.id} filter={filter} />
      ))}
      {rest.length > 0 && (
        <FilterButton
          filters={rest}
          label={shown.length > 0 ? t('lists.moreFilters') : t('lists.filters')}
        />
      )}
    </>
  );
  return <div className="mb-4 flex flex-wrap items-center gap-2">{content}</div>;
}

const pillClass = (active: boolean) =>
  'inline-flex h-10 shrink-0 cursor-default items-center gap-2 rounded-[var(--radius-control)] border px-3 text-sm font-semibold transition-colors ' +
  'data-[focus-visible]:outline-focus-ring outline-none data-[focus-visible]:outline-2 data-[focus-visible]:outline-offset-2 ' +
  (active
    ? 'border-brand text-brand bg-brand/10 data-[hovered]:bg-brand/15 data-[pressed]:bg-brand/20'
    : 'border-line bg-surface text-ink data-[hovered]:border-brand data-[hovered]:text-brand data-[pressed]:bg-ghost-active');

/** One filter as its own dropdown: "Status", or "Status: Assigned" once chosen. */
function FilterMenu({ filter }: { filter: SelectFilter }) {
  const items = [{ value: '', label: filter.allLabel }, ...filter.options];
  const chosen = filter.options.find((option) => option.value === filter.value);
  return (
    <Select
      aria-label={filter.label}
      selectedKey={filter.value || '__all'}
      onSelectionChange={(key) =>
        filter.onChange(key === '__all' || key === null ? '' : String(key))
      }
      className="shrink-0"
    >
      <AriaButton className={pillClass(chosen !== undefined)}>
        <span className="max-w-48 truncate">
          {chosen ? `${filter.label}: ${chosen.label}` : filter.label}
        </span>
        <Icon name="chevronDown" className="size-4" />
      </AriaButton>
      <Popover className="border-line bg-surface min-w-(--trigger-width) rounded-[var(--radius-control)] border py-1 shadow-[0_8px_24px_rgba(25,33,43,0.16)]">
        <ListBox className="max-h-80 overflow-auto outline-none">
          {items.map((item) => (
            <ListBoxItem
              key={item.value || '__all'}
              id={item.value || '__all'}
              textValue={item.label}
              className="data-[focused]:bg-ghost-hover data-[selected]:text-brand cursor-default px-3 py-2 text-base outline-none data-[selected]:font-semibold"
            >
              {item.label}
            </ListBoxItem>
          ))}
        </ListBox>
      </Popover>
    </Select>
  );
}

function FilterButton({ filters, label }: { filters: ToolbarFilter[]; label: string }) {
  const { t } = useTranslation();
  const active = filters.filter((f) => f.value).length;
  return (
    <DialogTrigger>
      <AriaButton
        aria-label={active ? t('lists.filtersActive', { count: active, label }) : label}
        className={pillClass(active > 0)}
      >
        <Icon name="filter" className="size-5" />
        <span aria-hidden className="hidden sm:inline">
          {label}
        </span>
        {active > 0 && (
          <span
            aria-hidden
            className="bg-brand inline-flex h-5 min-w-5 items-center justify-center rounded-full px-1.5 text-xs font-bold text-white"
          >
            {active}
          </span>
        )}
        <Icon name="chevronDown" className="hidden size-4 sm:block" />
      </AriaButton>
      <Popover
        placement="bottom end"
        offset={8}
        className="border-line bg-surface w-[min(22rem,calc(100vw-2rem))] rounded-[var(--radius-card)] border shadow-[0_12px_32px_rgba(25,33,43,0.18)]"
      >
        <Dialog className="outline-none">
          {({ close }) => (
            <>
              <div className="border-rule flex items-center justify-between border-b px-4 py-3">
                <Heading slot="title" className="text-base font-bold">
                  {label}
                </Heading>
                {active > 0 && (
                  <SmallButton
                    variant="quiet"
                    onPress={() => filters.forEach((f) => f.value && f.onChange(''))}
                  >
                    {t('lists.clearFilters')}
                  </SmallButton>
                )}
              </div>
              <div className="grid gap-3 p-4">
                {filters.map((filter) => (
                  <FilterField key={filter.id} filter={filter} />
                ))}
              </div>
              <div className="border-rule flex justify-end border-t px-4 py-3">
                <SmallButton variant="primary" onPress={close}>
                  {t('lists.done')}
                </SmallButton>
              </div>
            </>
          )}
        </Dialog>
      </Popover>
    </DialogTrigger>
  );
}

function FilterField({ filter }: { filter: ToolbarFilter }): ReactNode {
  if (filter.kind === 'date') {
    return (
      <DateInput
        id={filter.id}
        label={filter.label}
        value={filter.value}
        onChange={filter.onChange}
      />
    );
  }
  return (
    <FilterSelect
      label={filter.label}
      allLabel={filter.allLabel}
      value={filter.value}
      options={filter.options}
      onChange={filter.onChange}
    />
  );
}
