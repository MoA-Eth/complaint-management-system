import { Injectable } from '@nestjs/common';
import type { AuditLog, Prisma } from '../../generated/prisma/index.js';
import { addisDayStart, DAY_MS } from '../common/addis-time.js';
import { pageWindow, type Page } from '../common/paging.js';
import { PrismaService } from '../prisma/prisma.service.js';
import type { ListAuditDto } from './dto/list-audit.dto.js';

export interface AuditListItem {
  id: string;
  occurredAt: string;
  actorType: AuditLog['actorType'];
  actor: { id: string; name: string | null; email: string | null } | null;
  action: string;
  entityType: string;
  entityId: string;
  /** A readable label for the entity, e.g. a complaint's reference number. */
  entityLabel: string | null;
  before: unknown;
  after: unknown;
  /**
   * Names for the staff, departments and categories that before / after refer to by id or code,
   * so the screen can say who and where instead of showing ids.
   */
  names: Record<string, string>;
  ipAddress: string | null;
  userAgent: string | null;
  requestId: string | null;
}

export type AuditPage = Page<AuditListItem>;

/** Fields in before / after that hold a staff user's id. */
const STAFF_FIELDS = ['assigneeId', 'memberIds'];
/** Fields that hold a department's id or code. */
const UNIT_FIELDS = ['responsibleUnitId', 'workUnitId', 'workUnit'];
/** Fields that hold category codes. */
const CATEGORY_FIELDS = ['tipTypes'];

/** The strings a row's before / after hold under some fields (a value or a list of values). */
function referenced(rows: Pick<AuditLog, 'before' | 'after'>[], fields: string[]): string[] {
  const found = new Set<string>();
  for (const row of rows) {
    for (const side of [row.before, row.after]) {
      if (!side || typeof side !== 'object' || Array.isArray(side)) continue;
      for (const field of fields) {
        const value = (side as Record<string, unknown>)[field];
        for (const item of Array.isArray(value) ? value : [value]) {
          if (typeof item === 'string' && item !== '') found.add(item);
        }
      }
    }
  }
  return [...found];
}

/** At most this many complaints and staff a search term resolves to. */
const SEARCH_MATCH_LIMIT = 200;

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** The distinct staff user ids among some audit rows' actors. */
function staffActorIds(rows: Pick<AuditLog, 'actorId'>[]): string[] {
  const ids = rows
    .map((row) => row.actorId)
    .filter((id): id is string => id !== null && UUID.test(id));
  return [...new Set(ids)];
}

/** Staff names for the actor ids of some audit rows. Accounts are never deleted, only disabled. */
export async function actorNames(
  prisma: PrismaService,
  rows: Pick<AuditLog, 'actorId'>[],
): Promise<Map<string, string>> {
  const ids = staffActorIds(rows);
  if (ids.length === 0) return new Map();
  const users = await prisma.staffUser.findMany({
    where: { id: { in: ids } },
    select: { id: true, fullName: true },
  });
  return new Map(users.map((user) => [user.id, user.fullName]));
}

/** Reading the audit trail (FR-020). Writing stays in AuditService. */
@Injectable()
export class AuditQueryService {
  constructor(private readonly prisma: PrismaService) {}

  async list(query: ListAuditDto): Promise<AuditPage> {
    const where: Prisma.AuditLogWhereInput = {};
    if (query.action) {
      where.action = query.action.endsWith('.') ? { startsWith: query.action } : query.action;
    }
    if (query.entityType) where.entityType = query.entityType;
    if (query.entityId) where.entityId = query.entityId;
    if (query.actorType) where.actorType = query.actorType;
    if (query.actorId) where.actorId = query.actorId;
    if (query.from || query.to) {
      where.occurredAt = {
        ...(query.from ? { gte: addisDayStart(query.from) } : {}),
        ...(query.to ? { lt: new Date(addisDayStart(query.to).getTime() + DAY_MS) } : {}),
      };
    }
    if (query.q) where.AND = [await this.searchCondition(query.q)];

    const [total, page] = await this.prisma.$transaction([
      this.prisma.auditLog.count({ where }),
      this.prisma.auditLog.findMany({ where, orderBy: { id: 'desc' }, ...pageWindow(query) }),
    ]);

    const actorIds = staffActorIds(page);
    const actors = actorIds.length
      ? await this.prisma.staffUser.findMany({
          where: { id: { in: actorIds } },
          select: { id: true, fullName: true, email: true },
        })
      : [];
    const actorById = new Map(actors.map((a) => [a.id, a]));

    const complaintIds = page
      .filter((r) => r.entityType === 'complaint' && UUID.test(r.entityId))
      .map((r) => r.entityId);
    const complaints = complaintIds.length
      ? await this.prisma.complaint.findMany({
          where: { id: { in: [...new Set(complaintIds)] } },
          select: { id: true, referenceNumber: true },
        })
      : [];
    const userIds = page
      .filter((r) => r.entityType === 'staff_user' && UUID.test(r.entityId))
      .map((r) => r.entityId);
    const users = userIds.length
      ? await this.prisma.staffUser.findMany({
          where: { id: { in: [...new Set(userIds)] } },
          select: { id: true, email: true },
        })
      : [];
    const categoryIds = page
      .filter((r) => r.entityType === 'category' && UUID.test(r.entityId))
      .map((r) => r.entityId);
    const categories = categoryIds.length
      ? await this.prisma.category.findMany({
          where: { id: { in: [...new Set(categoryIds)] } },
          select: { id: true, nameEn: true },
        })
      : [];
    const labels = new Map<string, string>([
      ...complaints.map((c): [string, string] => [`complaint:${c.id}`, c.referenceNumber]),
      ...users.map((u): [string, string] => [`staff_user:${u.id}`, u.email]),
      ...categories.map((c): [string, string] => [`category:${c.id}`, c.nameEn]),
    ]);
    const names = await this.referencedNames(page);

    return {
      items: page.map((row) => {
        const actor = row.actorId ? actorById.get(row.actorId) : undefined;
        return {
          id: row.id.toString(),
          occurredAt: row.occurredAt.toISOString(),
          actorType: row.actorType,
          actor: row.actorId
            ? { id: row.actorId, name: actor?.fullName ?? null, email: actor?.email ?? null }
            : null,
          action: row.action,
          entityType: row.entityType,
          entityId: row.entityId,
          entityLabel: labels.get(`${row.entityType}:${row.entityId}`) ?? null,
          before: row.before,
          after: row.after,
          names: Object.fromEntries(
            referenced([row], [...STAFF_FIELDS, ...UNIT_FIELDS, ...CATEGORY_FIELDS])
              .filter((key) => names.has(key))
              .map((key) => [key, names.get(key)!]),
          ),
          ipAddress: row.ipAddress,
          userAgent: row.userAgent,
          requestId: row.requestId,
        };
      }),
      total,
      page: query.page,
      pageSize: query.pageSize,
    };
  }

  /** Names for the staff ids, department ids or codes, and category codes some rows refer to. */
  private async referencedNames(rows: AuditLog[]): Promise<Map<string, string>> {
    const staffIds = referenced(rows, STAFF_FIELDS).filter((id) => UUID.test(id));
    const units = referenced(rows, UNIT_FIELDS);
    const unitIds = units.filter((key) => UUID.test(key));
    const unitCodes = units.filter((key) => !UUID.test(key));
    const categoryCodes = referenced(rows, CATEGORY_FIELDS);
    const [staff, workUnits, categories] = await Promise.all([
      staffIds.length
        ? this.prisma.staffUser.findMany({
            where: { id: { in: staffIds } },
            select: { id: true, fullName: true },
          })
        : [],
      units.length
        ? this.prisma.workUnit.findMany({
            where: { OR: [{ id: { in: unitIds } }, { code: { in: unitCodes } }] },
            select: { id: true, code: true, nameEn: true },
          })
        : [],
      categoryCodes.length
        ? this.prisma.category.findMany({
            where: { code: { in: categoryCodes } },
            select: { code: true, nameEn: true },
          })
        : [],
    ]);
    return new Map<string, string>([
      ...staff.map((s): [string, string] => [s.id, s.fullName]),
      ...workUnits.flatMap((u): [string, string][] => [
        [u.id, u.nameEn],
        [u.code, u.nameEn],
      ]),
      ...categories.map((c): [string, string] => [c.code, c.nameEn]),
    ]);
  }

  /**
   * Free-text search: entries about complaints whose reference number contains the text, and
   * entries by or about staff whose name or email contains it. The audit log stores ids, not
   * names, so the text is first resolved to ids (capped, as a search should be specific).
   */
  private async searchCondition(q: string): Promise<Prisma.AuditLogWhereInput> {
    const text = { contains: q, mode: 'insensitive' as const };
    const [complaints, staff] = await Promise.all([
      this.prisma.complaint.findMany({
        where: { referenceNumber: text },
        select: { id: true },
        take: SEARCH_MATCH_LIMIT,
      }),
      this.prisma.staffUser.findMany({
        where: { OR: [{ fullName: text }, { email: text }] },
        select: { id: true },
        take: SEARCH_MATCH_LIMIT,
      }),
    ]);
    const complaintIds = complaints.map((c) => c.id);
    const staffIds = staff.map((u) => u.id);
    return {
      OR: [
        { entityType: 'complaint', entityId: { in: complaintIds } },
        { entityType: 'staff_user', entityId: { in: staffIds } },
        { actorId: { in: staffIds } },
      ],
    };
  }
}
