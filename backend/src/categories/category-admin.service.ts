import { Injectable, NotFoundException } from '@nestjs/common';
import type { Category, Prisma, ReportKind } from '../../generated/prisma/index.js';
import { AuditService } from '../audit/audit.service.js';
import type { StaffPrincipal } from '../auth/auth.decorators.js';
import type { RequestMeta } from '../common/request-meta.js';
import { validationFailed } from '../common/validation.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { cleanNameI18n, localizedName, type LocalizedName } from './categories.service.js';
import type { CreateCategoryDto, UpdateCategoryDto } from './dto/category.dto.js';

export interface AdminCategory {
  id: string;
  code: string;
  /** Listed on the complaint form or the tip form. */
  kind: ReportKind;
  name: LocalizedName;
  isSensitive: boolean;
  /** Usually handled by a committee (US-016). */
  committeeByDefault: boolean;
  isActive: boolean;
  sortOrder: number;
  /** Reports naming it as a category, including through its subcategories. */
  complaintCount: number;
  children: AdminCategory[];
}

/** "Delay in delivery!" -> "DELAY_IN_DELIVERY". */
export function codeFromName(name: string): string {
  const code = name
    .normalize('NFKD')
    .replace(/\p{M}/gu, '') // é -> e
    .replace(/[^\p{L}\p{N}]+/gu, '_')
    .replace(/^_+|_+$/g, '')
    .toUpperCase()
    .replace(/[^A-Z0-9_]/g, '');
  return code.slice(0, 40) || 'CATEGORY';
}

const order = [{ sortOrder: 'asc' as const }, { nameEn: 'asc' as const }];

/** Category management under Settings (BRD section 8: managed without software development). */
@Injectable()
export class CategoryAdminService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  /** Every category, active or not, with how many complaints use it. */
  async listAll(): Promise<AdminCategory[]> {
    const [categories, counts] = await Promise.all([
      this.prisma.category.findMany({ orderBy: order }),
      this.prisma.complaintTipType.groupBy({ by: ['categoryId'], _count: { _all: true } }),
    ]);
    const countById = new Map(counts.map((row) => [row.categoryId, row._count._all]));
    const view = (category: Category): AdminCategory => ({
      id: category.id,
      code: category.code,
      kind: category.kind,
      name: localizedName(category),
      isSensitive: category.isSensitive,
      committeeByDefault: category.committeeByDefault,
      isActive: category.isActive,
      sortOrder: category.sortOrder,
      complaintCount: countById.get(category.id) ?? 0,
      children: [],
    });
    const roots = categories.filter((c) => c.parentId === null).map(view);
    const rootById = new Map(roots.map((root) => [root.id, root]));
    for (const category of categories) {
      const root = category.parentId ? rootById.get(category.parentId) : undefined;
      if (!root) continue;
      const child = view(category);
      root.children.push(child);
      // A category's figure includes its subcategories, so the tree adds up.
      root.complaintCount += child.complaintCount;
    }
    return roots;
  }

  async create(dto: CreateCategoryDto, actor: StaffPrincipal, meta: RequestMeta) {
    return this.prisma.$transaction(async (tx) => {
      let prefix = '';
      let kind: ReportKind = dto.kind ?? 'TIP';
      if (dto.parentId) {
        const parent = await tx.category.findUnique({ where: { id: dto.parentId } });
        if (!parent) throw validationFailed({ parentId: ['Choose an existing category'] });
        if (parent.parentId) {
          throw validationFailed({
            parentId: ['Subcategories cannot have their own subcategories'],
          });
        }
        prefix = `${parent.code}.`;
        kind = parent.kind;
      }

      // Codes are stable keys for integrations; make one from the name and keep it unique.
      const base = `${prefix}${codeFromName(dto.nameEn)}`;
      const taken = new Set(
        (
          await tx.category.findMany({
            where: { code: { startsWith: base } },
            select: { code: true },
          })
        ).map((row) => row.code),
      );
      let code = base;
      for (let n = 2; taken.has(code); n++) code = `${base}_${n}`;

      const created = await tx.category.create({
        data: {
          code,
          kind,
          parentId: dto.parentId ?? null,
          nameEn: dto.nameEn,
          nameAm: dto.nameAm ?? null,
          nameI18n: cleanNameI18n(dto.nameI18n, 120),
          isSensitive: dto.isSensitive ?? false,
          committeeByDefault: dto.committeeByDefault ?? false,
          sortOrder: dto.sortOrder ?? 0,
        },
      });
      await this.audit.record(tx, {
        actorType: 'STAFF',
        actorId: actor.id,
        action: 'category.created',
        entityType: 'category',
        entityId: created.id,
        after: snapshot(created),
        meta,
      });
      return { id: created.id, code: created.code };
    });
  }

  async update(id: string, dto: UpdateCategoryDto, actor: StaffPrincipal, meta: RequestMeta) {
    return this.prisma.$transaction(async (tx) => {
      const category = await tx.category.findUnique({ where: { id } });
      if (!category) {
        throw new NotFoundException({ code: 'CATEGORY_NOT_FOUND', message: 'Category not found.' });
      }
      const data: Prisma.CategoryUpdateInput = {};
      if (dto.nameEn !== undefined) data.nameEn = dto.nameEn;
      if (dto.nameAm !== undefined) data.nameAm = dto.nameAm;
      if (dto.nameI18n !== undefined) data.nameI18n = cleanNameI18n(dto.nameI18n, 120);
      if (dto.isSensitive !== undefined) data.isSensitive = dto.isSensitive;
      if (dto.committeeByDefault !== undefined) data.committeeByDefault = dto.committeeByDefault;
      if (dto.isActive !== undefined) data.isActive = dto.isActive;
      if (dto.sortOrder !== undefined) data.sortOrder = dto.sortOrder;

      const updated = await tx.category.update({ where: { id }, data });
      const before = snapshot(category);
      const after = snapshot(updated);
      const changed = SNAPSHOT_FIELDS.filter((key) => before[key] !== after[key]);
      if (changed.length > 0) {
        await this.audit.record(tx, {
          actorType: 'STAFF',
          actorId: actor.id,
          action: 'category.updated',
          entityType: 'category',
          entityId: id,
          before: Object.fromEntries(changed.map((key) => [key, before[key]])),
          after: Object.fromEntries(changed.map((key) => [key, after[key]])),
          meta,
        });
      }
      return { id: updated.id, code: updated.code };
    });
  }
}

const SNAPSHOT_FIELDS = [
  'code',
  'kind',
  'nameEn',
  'nameAm',
  'names',
  'isSensitive',
  'committeeByDefault',
  'isActive',
  'sortOrder',
] as const;

function snapshot(
  category: Category,
): Pick<Category, Exclude<(typeof SNAPSHOT_FIELDS)[number], 'names'>> & { names: string } {
  return {
    code: category.code,
    kind: category.kind,
    nameEn: category.nameEn,
    nameAm: category.nameAm,
    names: JSON.stringify(category.nameI18n ?? {}),
    isSensitive: category.isSensitive,
    committeeByDefault: category.committeeByDefault,
    isActive: category.isActive,
    sortOrder: category.sortOrder,
  };
}
