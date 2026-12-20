import { useEffect, useState, type FormEvent } from 'react';
import { useSearchParams } from 'react-router';

/**
 * Search, filters and page of a staff list, kept in the URL so a filtered list can be bookmarked,
 * shared and restored with the back button. Changing a search or filter goes back to page 1.
 * The search runs as you type, once typing pauses; Enter runs it at once.
 */
/** How long typing must pause before the search runs. */
const SEARCH_DELAY_MS = 350;

export function useListParams<K extends string>(filterKeys: readonly K[]) {
  const [params, setParams] = useSearchParams();
  const q = params.get('q') ?? '';
  const page = Math.max(1, Number(params.get('page')) || 1);
  const filter = (key: K): string => params.get(key) ?? '';

  // What is typed in the search box. When the URL's search changes from elsewhere (Clear, back
  // button), the box shows it again: React's "adjust state when a prop changes" pattern. A search
  // the box itself just ran is left alone, so letters typed meanwhile are not lost.
  const [search, setSearch] = useState(q);
  const [shownQ, setShownQ] = useState(q);
  const [ranQ, setRanQ] = useState(q);
  if (q !== shownQ) {
    setShownQ(q);
    if (q !== ranQ) setSearch(q);
  }

  // Search as you type, once typing pauses. Replaces the history entry, so Back skips the letters.
  useEffect(() => {
    const typed = search.trim();
    if (typed === q) return undefined;
    const timer = setTimeout(() => {
      setRanQ(typed);
      setParams(
        (current) => {
          const next = new URLSearchParams(current);
          if (typed) next.set('q', typed);
          else next.delete('q');
          next.delete('page');
          return next;
        },
        { replace: true },
      );
    }, SEARCH_DELAY_MS);
    return () => clearTimeout(timer);
  }, [search, q, setParams]);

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
      setRanQ(search.trim());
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
