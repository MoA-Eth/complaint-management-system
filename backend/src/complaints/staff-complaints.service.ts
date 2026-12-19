import { Injectable, NotFoundException } from '@nestjs/common';
import type { Prisma } from '../../generated/prisma/index.js';
import { AuditService } from '../audit/audit.service.js';
import { actorNames } from '../audit/audit-query.service.js';
import type { StaffPrincipal } from '../auth/auth.decorators.js';
import type { RequestMeta } from '../common/request-meta.js';
import { PrismaService } from '../prisma/prisma.service.js';
import type { ListComplaintsDto } from './dto/list-complaints.dto.js';
import type {
  Page,
  StaffCategoryRef,
  StaffComplaintDetail,
  StaffComplaintListItem,
} from './dto/staff-complaint-views.js';

const categoryInclude = { category: { include: { parent: true } } } as const;

type WithCategory = Prisma.ComplaintGetPayload<{ include: typeof categoryInclude }>;

function categoryRef({ category }: WithCategory): StaffCategoryRef {
  return {
    id: category.id,
    name: { en: category.nameEn, am: category.nameAm },
    isSensitive: category.isSensitive || (category.parent?.isSensitive ?? false),
    parent: category.parent
      ? { id: category.parent.id, name: { en: category.parent.nameEn, am: category.parent.nameAm } }
      : null,
  };
}

function listItem(complaint: WithCategory): StaffComplaintListItem {
  return {
    id: complaint.id,
    referenceNumber: complaint.referenceNumber,
    subject: complaint.subject,
    status: complaint.status,
    channel: complaint.channel,
    region: complaint.region,
    receivedAt: complaint.receivedAt.toISOString(),
    isAnonymous: complaint.isAnonymous,
    category: categoryRef(complaint),
  };
}

/** Complaints as staff see them: every field, including the complainant's identity. */
@Injectable()
export class StaffComplaintsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  async list(query: ListComplaintsDto): Promise<Page<StaffComplaintListItem>> {
    const where: Prisma.ComplaintWhereInput = {};
    if (query.status) where.status = query.status;
    if (query.channel) where.channel = query.channel;
    if (query.region) where.region = query.region;
    if (query.categoryId) {
      where.OR = [{ categoryId: query.categoryId }, { category: { parentId: query.categoryId } }];
    }
    if (query.q) {
      const text = { contains: query.q, mode: 'insensitive' as const };
      where.AND = [{ OR: [{ referenceNumber: text }, { subject: text }] }];
    }

    const [total, rows] = await this.prisma.$transaction([
      this.prisma.complaint.count({ where }),
      this.prisma.complaint.findMany({
        where,
        include: categoryInclude,
        orderBy: [{ receivedAt: 'desc' }, { id: 'desc' }],
        skip: (query.page - 1) * query.pageSize,
        take: query.pageSize,
      }),
    ]);
    return { items: rows.map(listItem), total, page: query.page, pageSize: query.pageSize };
  }

  /**
   * One complaint with its history. Opening a case shows the complainant's personal data, so
   * every view is audited (BR-07).
   */
  async detail(
    id: string,
    actor: StaffPrincipal,
    meta: RequestMeta,
  ): Promise<StaffComplaintDetail> {
    const complaint = await this.prisma.complaint.findUnique({
      where: { id },
      include: categoryInclude,
    });
    if (!complaint) {
      throw new NotFoundException({ code: 'COMPLAINT_NOT_FOUND', message: 'Complaint not found.' });
    }

    await this.audit.record(this.prisma, {
      actorType: 'STAFF',
      actorId: actor.id,
      action: 'complaint.viewed',
      entityType: 'complaint',
      entityId: id,
      meta,
    });

    // Views are in the audit log; the case history shows what happened to the complaint.
    const entries = await this.prisma.auditLog.findMany({
      where: { entityType: 'complaint', entityId: id, action: { not: 'complaint.viewed' } },
      orderBy: { id: 'asc' },
      take: 200,
    });
    const names = await actorNames(this.prisma, entries);

    return {
      ...listItem(complaint),
      description: complaint.description,
      locationDetail: complaint.locationDetail,
      relatedOffice: complaint.relatedOffice,
      statusChangedAt: complaint.statusChangedAt.toISOString(),
      complainant: complaint.isAnonymous
        ? null
        : {
            name: complaint.complainantName,
            phone: complaint.complainantPhone,
            email: complaint.complainantEmail,
            preferredContact: complaint.preferredContact,
            smsConsent: complaint.smsConsent,
          },
      preferredLanguage: complaint.preferredLanguage,
      history: entries.map((entry) => ({
        id: entry.id.toString(),
        occurredAt: entry.occurredAt.toISOString(),
        action: entry.action,
        actor: {
          type: entry.actorType,
          id: entry.actorId,
          name: entry.actorId ? (names.get(entry.actorId) ?? null) : null,
        },
        before: entry.before,
        after: entry.after,
      })),
    };
  }
}
