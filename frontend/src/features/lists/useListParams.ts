import { useState, type FormEvent } from 'react';
import { useSearchParams } from 'react-router';

/**
 * Search, filters and page of a staff list, kept in the URL so a filtered list can be bookmarked,
 * shared and restored with the back button. Changing a search or filter goes back to page 1.
 */
export function useListParams<K extends string>(filterKeys: readonly K[]) {
  const [params, setParams] = useSearchParams();
  const q = params.get('q') ?? '';
  const page = Math.max(1, Number(params.get('page')) || 1);
  const filter = (key: K): string => params.get(key) ?? '';

  // What is typed in the search box. When the URL's search changes (Search, Clear, back button),
  // the box shows it again: React's "adjust state when a prop changes" pattern, without an effect.
  const [search, setSearch] = useState(q);
  const [shownQ, setShownQ] = useState(q);
  if (q !== shownQ) {
    setShownQ(q);
    setSearch(q);
  }

  /** Writes to the URL; anything but a page change goes back to page 1. */
  const write = (changes: Record<string, string | undefined>) => {
    const next = new URLSearchParams(params);
    for (const [key, value] of Object.entries(changes)) {
      if (value) next.set(key, value);
      else next.delete(key);
    }
    if (!('page' in changes)) next.delete('page');
    setParams(next);
  };

  return {
    q,
    page,
    filter,
    search,
    setSearch,
    onSearch: (event?: FormEvent) => {
      event?.preventDefault();
      write({ q: search.trim() });
    },
    /** Removes the search, keeping the filters. */
    clearSearch: () => write({ q: '' }),
    /** Sets filters; an empty value removes one. */
    update: (changes: Partial<Record<K, string>>) => write(changes),
    setPage: (to: number) => write({ page: to > 1 ? String(to) : '' }),
    clear: () => setParams(new URLSearchParams()),
    hasFilters: Boolean(q) || filterKeys.some((key) => filter(key)),
  };
}
