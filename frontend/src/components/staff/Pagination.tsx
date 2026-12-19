import { useTranslation } from 'react-i18next';
import { formatNumber } from '@/lib/format';
import { SmallButton } from './controls';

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

/** The line above a list: how many match, and a way back to everything. Announced on change. */
export function ResultBar({ summary, onClear }: { summary: string; onClear?: () => void }) {
  const { t } = useTranslation();
  return (
    <div className="mb-3 flex flex-wrap items-center justify-between gap-2" aria-live="polite">
      <p className="text-base">{summary}</p>
      {onClear && (
        <SmallButton variant="quiet" onPress={onClear}>
          {t('lists.clear')}
        </SmallButton>
      )}
    </div>
  );
}

/** Previous / Next with "Page 2 of 10". Renders nothing when everything fits on one page. */
export function Pagination({ info, onPage }: { info: PageInfo; onPage: (page: number) => void }) {
  const { t, i18n } = useTranslation();
  const pages = Math.max(1, Math.ceil(info.total / info.pageSize));
  if (pages <= 1) return null;
  // The buttons sit under the list: start the new page from its top, not where the old one ended.
  const go = (to: number) => {
    onPage(to);
    document.querySelector('main')?.scrollIntoView?.({ block: 'start' });
  };
  return (
    <nav
      aria-label={t('lists.pagination')}
      className="mt-6 flex items-center justify-between gap-4"
    >
      <SmallButton icon="chevronLeft" isDisabled={info.page <= 1} onPress={() => go(info.page - 1)}>
        {t('lists.previous')}
      </SmallButton>
      <span className="text-base">
        {t('lists.pageOf', {
          page: formatNumber(info.page, i18n.language),
          pages: formatNumber(pages, i18n.language),
        })}
      </span>
      <SmallButton isDisabled={info.page >= pages} onPress={() => go(info.page + 1)}>
        {t('lists.next')}
      </SmallButton>
    </nav>
  );
}
