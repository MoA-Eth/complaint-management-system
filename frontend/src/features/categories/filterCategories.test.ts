import type { AdminCategory } from '@/api/staff';
import { countCategories, filterCategories } from './filterCategories';

function category(
  code: string,
  en: string,
  extra: Partial<AdminCategory> = {},
  children: AdminCategory[] = [],
): AdminCategory {
  return {
    id: code,
    code,
    kind: 'COMPLAINT',
    name: { en, am: null },
    isSensitive: false,
    committeeByDefault: false,
    isActive: true,
    sortOrder: 0,
    complaintCount: 0,
    children,
    ...extra,
  };
}

const tree = [
  category('SERVICE', 'Service delivery', {}, [
    category('SERVICE.DELAY', 'Delayed service'),
    category('SERVICE.FEES', 'Unofficial fees', { isActive: false }),
  ]),
  category('CONDUCT', 'Staff conduct', { isSensitive: true }, [
    category('CONDUCT.FRAUD', 'Fraud or corruption', { isSensitive: true }),
  ]),
  category('OTHER', 'Something else', { isActive: false }),
];

describe('filterCategories', () => {
  it('lists everything when there is no search or status', () => {
    const groups = filterCategories(tree, '', '');
    expect(groups).toHaveLength(3);
    expect(countCategories(groups)).toBe(6);
  });

  it('keeps a matching subcategory under its category, as a heading only', () => {
    const groups = filterCategories(tree, '  FEES ', '');
    expect(groups).toEqual([
      { category: tree[0], matches: false, children: [tree[0]?.children[1]] },
    ]);
    expect(countCategories(groups)).toBe(1);
  });

  it('keeps all subcategories of a category whose own name matches', () => {
    const groups = filterCategories(tree, 'service delivery', '');
    expect(groups[0]?.matches).toBe(true);
    expect(groups[0]?.children).toHaveLength(2);
  });

  it('filters by status, including subcategories of a category that does not match', () => {
    const hidden = filterCategories(tree, '', 'hidden');
    expect(hidden.map((g) => [g.category.code, g.matches, g.children.map((c) => c.code)])).toEqual([
      ['SERVICE', false, ['SERVICE.FEES']],
      ['OTHER', true, []],
    ]);
    expect(countCategories(filterCategories(tree, '', 'sensitive'))).toBe(2);
  });

  it('matches the category code and returns nothing for an unknown word', () => {
    expect(filterCategories(tree, 'conduct.fraud', '')[0]?.children[0]?.code).toBe('CONDUCT.FRAUD');
    expect(filterCategories(tree, 'tractor', '')).toEqual([]);
  });
});
