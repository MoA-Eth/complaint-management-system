import { useTranslation } from 'react-i18next';
import { Button as AriaButton } from 'react-aria-components';
import type { FilterChip } from '@/features/lists/PageToolbar';
import { formatNumber } from '@/lib/format';
import { SmallButton } from './controls';
import { Icon } from './Icon';

export interface PageInfo {
  total: number;
  page: number;
  pageSize: number;
}

/** "Showing 26 to 50 of 240 users": numbers formatted for the reader's language. */
export function useShowing(info: PageInfo | undefined) {
  const { i18n } = useTranslation();
  if (!info) return null;
  return {
    from: formatNumber(info.total === 0 ? 0 : (info.page - 1) * info.pageSize + 1, i18n.language),
    to: formatNumber(Math.min(info.total, info.page * info.pageSize), i18n.language),
    total: formatNumber(info.total, i18n.language),
    count: info.total,
  };
}

/**
 * The line above a list: how many match, the search and filters in use (each removable, since
 * the filters themselves sit behind a button in the top bar), and a way back to everything.
 */
export function ResultBar({
  summary,
  onClear,
  chips = [],
  clearLabel,
}: {
  summary: string;
  onClear?: () => void;
  chips?: FilterChip[];
  /** Defaults to "Clear search and filters"; pages without a search say "Clear filters". */
  clearLabel?: string;
}) {
  const { t } = useTranslation();
  return (
    <div className="mb-3 flex flex-wrap items-center gap-x-3 gap-y-2">
      <p className="text-base" aria-live="polite">
        {summary}
      </p>
      {chips.length > 0 && (
        <ul aria-label={t('lists.inUse')} className="flex flex-wrap items-center gap-2">
          {chips.map((chip) => (
            <li
              key={chip.key}
              className="border-line bg-surface-muted inline-flex h-7 items-center gap-1 rounded-full border pr-1 pl-3 text-sm"
            >
              {chip.label}
              <AriaButton
                aria-label={t('lists.removeFilter', { label: chip.label })}
                onPress={chip.onRemove}
                className="text-ink-muted data-[hovered]:bg-ghost-hover data-[hovered]:text-ink data-[focus-visible]:outline-focus-ring inline-flex size-5 cursor-default items-center justify-center rounded-full outline-none data-[focus-visible]:outline-2"
              >
                <Icon name="close" className="size-3.5" />
              </AriaButton>
            </li>
          ))}
        </ul>
      )}
      {onClear && (
        <SmallButton variant="quiet" onPress={onClear} className="ml-auto">
          {clearLabel ?? t('lists.clear')}
        </SmallButton>
      )}
    </div>
  );
}

/** Page numbers to offer: all of them when few, else the ends and the pages around this one. */
function pageList(page: number, pages: number): (number | 'gap')[] {
  if (pages <= 7) return Array.from({ length: pages }, (_, i) => i + 1);
  const near =
    page <= 4
      ? [2, 3, 4, 5]
      : page >= pages - 3
        ? [pages - 4, pages - 3, pages - 2, pages - 1]
        : [page - 1, page, page + 1];
  const list = [1, ...near, pages];
  return list.flatMap((n, i) => (i > 0 && n - list[i - 1] > 1 ? ['gap' as const, n] : [n]));
}

/**
 * "Showing 1 to 25 of 240" on the left (when given), then Previous, the page numbers and Next.
 * Without a summary it renders nothing when everything fits on one page.
 */
export function Pagination({
  info,
  onPage,
  summary,
}: {
  info: PageInfo;
  onPage: (page: number) => void;
  summary?: string;
}) {
  const { t, i18n } = useTranslation();
  const pages = Math.max(1, Math.ceil(info.total / info.pageSize));
  if (pages <= 1 && !summary) return null;
  // The buttons sit under the list: start the new page from its top, not where the old one ended.
  const go = (to: number) => {
    onPage(to);
    document.querySelector('main')?.scrollIntoView?.({ block: 'start' });
  };
  return (
    <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
      {summary && (
        <p className="text-ink-muted text-sm" aria-live="polite">
          {summary}
        </p>
      )}
      {pages > 1 && (
        <nav aria-label={t('lists.pagination')} className="ml-auto flex items-center gap-2">
          <span className="sr-only">
            {t('lists.pageOf', {
              page: formatNumber(info.page, i18n.language),
              pages: formatNumber(pages, i18n.language),
            })}
          </span>
          <SmallButton isDisabled={info.page <= 1} onPress={() => go(info.page - 1)}>
            {t('lists.previous')}
          </SmallButton>
          <ul className="hidden items-center gap-1 sm:flex">
            {pageList(info.page, pages).map((n, i) =>
              n === 'gap' ? (
                <li key={`gap-${i}`} aria-hidden className="text-ink-muted px-1">
                  …
                </li>
              ) : (
                <li key={n}>
                  <button
                    type="button"
                    aria-label={t('lists.page', { page: formatNumber(n, i18n.language) })}
                    aria-current={n === info.page ? 'page' : undefined}
                    onClick={() => go(n)}
                    className={
                      'inline-flex h-9 min-w-9 cursor-pointer items-center justify-center rounded-[var(--radius-control)] border px-2 text-sm font-semibold transition-colors ' +
                      'focus-visible:outline-focus-ring outline-none focus-visible:outline-2 focus-visible:outline-offset-2 ' +
                      (n === info.page
                        ? 'border-brand bg-brand text-white'
                        : 'border-line bg-surface text-ink hover:border-brand hover:text-brand')
                    }
                  >
                    {formatNumber(n, i18n.language)}
                  </button>
                </li>
              ),
            )}
          </ul>
          <SmallButton isDisabled={info.page >= pages} onPress={() => go(info.page + 1)}>
            {t('lists.next')}
            <Icon name="arrowRight" className="size-4" />
          </SmallButton>
        </nav>
      )}
    </div>
  );
}
