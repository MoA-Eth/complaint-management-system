import { Injectable } from '@nestjs/common';
import type { ReportKind } from '../../generated/prisma/index.js';
import { PrismaService } from '../prisma/prisma.service.js';

/** The other federal working languages, stored together in a name_i18n column. */
export const EXTRA_LANGUAGES = ['om', 'ti', 'so', 'aa'] as const;
export type ExtraLanguage = (typeof EXTRA_LANGUAGES)[number];

export interface LocalizedName {
  en: string;
  am: string | null;
  om?: string | null;
  ti?: string | null;
  so?: string | null;
  aa?: string | null;
}

/**
 * Cleans names sent by an administrator: only the four languages, trimmed, at most `max`
 * characters; empty ones are dropped (shown in English).
 */
export function cleanNameI18n(value: unknown, max: number): Partial<Record<ExtraLanguage, string>> {
  const clean: Partial<Record<ExtraLanguage, string>> = {};
  if (!value || typeof value !== 'object') return clean;
  for (const language of EXTRA_LANGUAGES) {
    const text = (value as Record<string, unknown>)[language];
    if (typeof text === 'string' && text.trim()) clean[language] = text.trim().slice(0, max);
  }
  return clean;
}

/** A row's name in every language; languages without a name are left out (shown in English). */
export function localizedName(row: {
  nameEn: string;
  nameAm: string | null;
  nameI18n?: unknown;
}): LocalizedName {
  const name: LocalizedName = { en: row.nameEn, am: row.nameAm };
  const extra = row.nameI18n;
  if (extra && typeof extra === 'object') {
    for (const language of EXTRA_LANGUAGES) {
      const value = (extra as Record<string, unknown>)[language];
      if (typeof value === 'string' && value.trim()) name[language] = value;
    }
  }
  return name;
}

export interface PublicCategory {
  id: string;
  code: string;
  name: LocalizedName;
  /** Active subcategories. Empty when complainants pick this category directly. */
  children: PublicCategory[];
}

/** A category a complaint can be filed against, with its parent when it is a subcategory. */
export interface FilingCategory {
  id: string;
  code: string;
  isSensitive: boolean;
  name: LocalizedName;
  parent: { id: string; code: string; name: LocalizedName } | null;
}

@Injectable()
export class CategoriesService {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * Active categories and their active subcategories, in display order (FR-004): the complaint
   * types or the tip types.
   */
  async listPublic(kind: ReportKind = 'TIP'): Promise<PublicCategory[]> {
    const order = [{ sortOrder: 'asc' as const }, { nameEn: 'asc' as const }];
    const roots = await this.prisma.category.findMany({
      where: { parentId: null, isActive: true, kind },
      orderBy: order,
      include: { children: { where: { isActive: true }, orderBy: order } },
    });
    return roots.map((root) => ({
      id: root.id,
      code: root.code,
      name: localizedName(root),
      children: root.children.map((child) => ({
        id: child.id,
        code: child.code,
        name: localizedName(child),
        children: [],
      })),
    }));
  }

  /**
   * The category if a complaint can be filed against it: it and its parent are active, and it has
   * no active subcategories (BR-03: the most specific category is required), and, when a kind is
   * given, it is for that kind of report. Otherwise null.
   */
  async findFilingCategory(id: string, kind?: ReportKind): Promise<FilingCategory | null> {
    const category = await this.prisma.category.findUnique({
      where: { id },
      include: { parent: true, children: { where: { isActive: true }, select: { id: true } } },
    });
    if (!category?.isActive || category.children.length > 0) return null;
    if (kind && category.kind !== kind) return null;
    if (category.parent && !category.parent.isActive) return null;
    return {
      id: category.id,
      code: category.code,
      isSensitive: category.isSensitive || (category.parent?.isSensitive ?? false),
      name: localizedName(category),
      parent: category.parent
        ? {
            id: category.parent.id,
            code: category.parent.code,
            name: localizedName(category.parent),
          }
        : null,
    };
  }

  /**
   * Every one of the given categories, if a report can name them all; otherwise null. Duplicates
   * are ignored. The order follows the request.
   */
  async findFilingCategories(ids: string[], kind?: ReportKind): Promise<FilingCategory[] | null> {
    const found: FilingCategory[] = [];
    for (const id of new Set(ids)) {
      const category = await this.findFilingCategory(id, kind);
      if (!category) return null;
      found.push(category);
    }
    return found;
  }
}
