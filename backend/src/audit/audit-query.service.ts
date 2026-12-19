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
  ipAddress: string | null;
  userAgent: string | null;
  requestId: string | null;
}

export type AuditPage = Page<AuditListItem>;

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
    const labels = new Map<string, string>([
      ...complaints.map((c): [string, string] => [`complaint:${c.id}`, c.referenceNumber]),
      ...users.map((u): [string, string] => [`staff_user:${u.id}`, u.email]),
    ]);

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
