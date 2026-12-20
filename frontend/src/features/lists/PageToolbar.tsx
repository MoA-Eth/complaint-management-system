import { createContext, useContext, useLayoutEffect, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { useTranslation } from 'react-i18next';
import {
  Button as AriaButton,
  Dialog,
  DialogTrigger,
  Heading,
  Input,
  Label,
  Popover,
  SearchField,
} from 'react-aria-components';
import { DateInput, FilterSelect, SmallButton, type Option } from '@/components/staff/controls';
import { Icon } from '@/components/staff/Icon';
import { fieldStates } from '@/components/ui/fieldStyles';
import { formatCalendarDate } from '@/lib/format';

/**
 * A list page's search and filters, shown in the staff top bar: the search box, then a filter
 * button that opens the page's filters. The top bar (StaffLayout) owns the place they go; a page
 * that renders <PageToolbar> takes it over, and the bar's own complaint search steps aside.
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

export function PageToolbar({
  search,
  filters = [],
}: {
  /** Leave out to keep the top bar's own complaint search, adding only the filter button. */
  search?: ToolbarSearch;
  filters?: ToolbarFilter[];
}) {
  const slot = useContext(ToolbarSlotContext);
  const claim = slot?.claim;
  const hasSearch = search !== undefined;
  useLayoutEffect(() => claim?.(hasSearch), [claim, hasSearch]);
  if (!slot?.element) return null;
  return createPortal(
    <>
      {search && (
        <SearchField
          value={search.value}
          onChange={search.onChange}
          onSubmit={() => search.onSubmit?.()}
          className="min-w-0 flex-1"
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
      {filters.length > 0 && <FilterButton filters={filters} />}
    </>,
    slot.element,
  );
}

function FilterButton({ filters }: { filters: ToolbarFilter[] }) {
  const { t } = useTranslation();
  const active = filters.filter((f) => f.value).length;
  return (
    <DialogTrigger>
      <AriaButton
        aria-label={active ? t('lists.filtersActive', { count: active }) : t('lists.filters')}
        className={
          'inline-flex h-10 shrink-0 cursor-default items-center gap-2 rounded-[var(--radius-control)] border px-3 text-sm font-semibold transition-colors ' +
          'data-[focus-visible]:outline-focus-ring outline-none data-[focus-visible]:outline-2 data-[focus-visible]:outline-offset-2 ' +
          (active
            ? 'border-brand text-brand bg-brand/10 data-[hovered]:bg-brand/15 data-[pressed]:bg-brand/20'
            : 'border-line bg-surface text-ink data-[hovered]:border-brand data-[hovered]:text-brand data-[pressed]:bg-ghost-active')
        }
      >
        <Icon name="filter" className="size-5" />
        <span aria-hidden className="hidden sm:inline">
          {t('lists.filters')}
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
                  {t('lists.filters')}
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
