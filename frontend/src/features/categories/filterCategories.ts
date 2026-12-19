import type { AdminCategory } from '@/api/staff';

export const CATEGORY_STATUSES = ['shown', 'hidden', 'sensitive'] as const;
export type CategoryStatus = (typeof CATEGORY_STATUSES)[number];

export interface CategoryGroup {
  category: AdminCategory;
  /** False when the category is listed only as the heading of matching subcategories. */
  matches: boolean;
  children: AdminCategory[];
}

const fold = (text: string) => text.normalize('NFKC').toLocaleLowerCase();

function textMatches(category: AdminCategory, q: string): boolean {
  if (!q) return true;
  return [category.name.en, category.name.am ?? '', category.code].some((text) =>
    fold(text).includes(q),
  );
}

function statusMatches(category: AdminCategory, status: CategoryStatus | ''): boolean {
  if (status === 'shown') return category.isActive;
  if (status === 'hidden') return !category.isActive;
  if (status === 'sensitive') return category.isSensitive;
  return true;
}

/**
 * Narrows the category tree to a search and a status. A subcategory keeps its category as a
 * heading, so a match is always shown in context; when the category's own name matches, all its
 * subcategories that fit the status stay listed.
 */
export function filterCategories(
  tree: AdminCategory[],
  search: string,
  status: CategoryStatus | '',
): CategoryGroup[] {
  const q = fold(search.trim());
  return tree.flatMap((category) => {
    const ownText = textMatches(category, q);
    const children = category.children.filter(
      (child) => statusMatches(child, status) && (ownText || textMatches(child, q)),
    );
    const matches = ownText && statusMatches(category, status);
    return matches || children.length > 0 ? [{ category, matches, children }] : [];
  });
}

/** How many categories and subcategories a tree or a filtered view lists as matches. */
export function countCategories(groups: CategoryGroup[]): number {
  return groups.reduce((sum, group) => sum + (group.matches ? 1 : 0) + group.children.length, 0);
}
