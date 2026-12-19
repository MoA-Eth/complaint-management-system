import type { ReadStream } from 'node:fs';
import { Injectable, NotFoundException } from '@nestjs/common';
import type { Prisma } from '../../generated/prisma/index.js';
import { AuditService } from '../audit/audit.service.js';
import { actorNames } from '../audit/audit-query.service.js';
import type { StaffPrincipal } from '../auth/auth.decorators.js';
import { pageWindow } from '../common/paging.js';
import type { RequestMeta } from '../common/request-meta.js';
import { PrismaService } from '../prisma/prisma.service.js';
import type { ListComplaintsDto } from './dto/list-complaints.dto.js';
import type {
  Page,
  StaffComplaintDetail,
  StaffComplaintListItem,
  StaffWorkUnitRef,
} from './dto/staff-complaint-views.js';
import { EvidenceStore } from './evidence-store.js';

const SUMMARY_LENGTH = 140;

const listInclude = {
  tipTypes: { include: { category: true }, orderBy: { category: { sortOrder: 'asc' } } },
  workUnit: true,
} as const satisfies Prisma.ComplaintInclude;

type ListRow = Prisma.ComplaintGetPayload<{ include: typeof listInclude }>;

const workUnitRef = (unit: { id: string; nameEn: string; nameAm: string | null }) =>
  ({ id: unit.id, name: { en: unit.nameEn, am: unit.nameAm } }) satisfies StaffWorkUnitRef;

function summarize(text: string): string {
  const flat = text.replace(/\s+/g, ' ').trim();
  return flat.length <= SUMMARY_LENGTH ? flat : `${flat.slice(0, SUMMARY_LENGTH - 1).trimEnd()}…`;
}

function listItem(complaint: ListRow): StaffComplaintListItem {
  return {
    id: complaint.id,
    referenceNumber: complaint.referenceNumber,
    summary: summarize(complaint.description),
    status: complaint.status,
    channel: complaint.channel,
    receivedAt: complaint.receivedAt.toISOString(),
    isAnonymous: complaint.isAnonymous,
    tipTypes: complaint.tipTypes.map(({ category }) => ({
      id: category.id,
      name: { en: category.nameEn, am: category.nameAm },
      isSensitive: category.isSensitive,
    })),
    otherTipType: complaint.otherTipType,
    workUnit: workUnitRef(complaint.workUnit),
  };
}

const notFound = () =>
  new NotFoundException({ code: 'COMPLAINT_NOT_FOUND', message: 'Complaint not found.' });

/** Reports as staff see them: every answer, the reporter's identity and the evidence files. */
@Injectable()
export class StaffComplaintsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly store: EvidenceStore,
  ) {}

  async list(query: ListComplaintsDto): Promise<Page<StaffComplaintListItem>> {
    const where: Prisma.ComplaintWhereInput = {};
    if (query.status) where.status = query.status;
    if (query.channel) where.channel = query.channel;
    if (query.workUnitId) where.workUnitId = query.workUnitId;
    if (query.tipTypeId) where.tipTypes = { some: { categoryId: query.tipTypeId } };
    if (query.q) {
      const text = { contains: query.q, mode: 'insensitive' as const };
      where.OR = [{ referenceNumber: text }, { description: text }, { suspectNames: text }];
    }

    const [total, rows] = await this.prisma.$transaction([
      this.prisma.complaint.count({ where }),
      this.prisma.complaint.findMany({
        where,
        include: listInclude,
        orderBy: [{ receivedAt: 'desc' }, { id: 'desc' }],
        ...pageWindow(query),
      }),
    ]);
    return { items: rows.map(listItem), total, page: query.page, pageSize: query.pageSize };
  }

  /**
   * One report with its history. Opening a case shows the reporter's personal data, so every
   * view is audited (BR-07).
   */
  async detail(
    id: string,
    actor: StaffPrincipal,
    meta: RequestMeta,
  ): Promise<StaffComplaintDetail> {
    const complaint = await this.prisma.complaint.findUnique({
      where: { id },
      include: {
        ...listInclude,
        suspectWorkUnit: true,
        attachments: { orderBy: { createdAt: 'asc' } },
      },
    });
    if (!complaint) throw notFound();

    await this.audit.record(this.prisma, {
      actorType: 'STAFF',
      actorId: actor.id,
      action: 'complaint.viewed',
      entityType: 'complaint',
      entityId: id,
      meta,
    });

    // Views and downloads are in the audit log; the case history shows what happened to the case.
    const entries = await this.prisma.auditLog.findMany({
      where: {
        entityType: 'complaint',
        entityId: id,
        action: { notIn: ['complaint.viewed', 'complaint.attachment_downloaded'] },
      },
      orderBy: { id: 'asc' },
      take: 200,
    });
    const names = await actorNames(this.prisma, entries);

    return {
      ...listItem(complaint),
      description: complaint.description,
      occurredOn: complaint.occurredOn ? complaint.occurredOn.toISOString().slice(0, 10) : null,
      incidentStatus: complaint.incidentStatus,
      suspectNames: complaint.suspectNames,
      suspectWorkUnit: complaint.suspectWorkUnit ? workUnitRef(complaint.suspectWorkUnit) : null,
      estimatedLossBirr: complaint.estimatedLossBirr?.toFixed(2) ?? null,
      harmToInstitution: complaint.harmToInstitution,
      harmToPeople: complaint.harmToPeople,
      otherHarm: complaint.otherHarm,
      evidence: complaint.evidence,
      evidenceNote: complaint.evidenceNote,
      attachments: complaint.attachments.map((file) => ({
        id: file.id,
        name: file.originalName,
        mediaType: file.mediaType,
        sizeBytes: file.sizeBytes,
        sha256: file.sha256,
      })),
      hasWitnesses: complaint.hasWitnesses,
      reportedElsewhere: complaint.reportedElsewhere,
      reportedElsewhereTo: complaint.reportedElsewhereTo,
      hasConflictOfInterest: complaint.hasConflictOfInterest,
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

  /** An evidence file, for download. Every download is audited, like opening the case. */
  async attachment(
    complaintId: string,
    attachmentId: string,
    actor: StaffPrincipal,
    meta: RequestMeta,
  ): Promise<{ name: string; mediaType: string; sizeBytes: number; stream: ReadStream }> {
    const file = await this.prisma.complaintAttachment.findFirst({
      where: { id: attachmentId, complaintId },
    });
    if (!file) {
      throw new NotFoundException({ code: 'ATTACHMENT_NOT_FOUND', message: 'File not found.' });
    }

    const stream = this.store.open(file.storageKey);
    // Fail before auditing if the file is missing from storage.
    await new Promise<void>((resolve, reject) => {
      stream.once('open', () => resolve());
      stream.once('error', reject);
    }).catch(() => {
      throw new NotFoundException({ code: 'ATTACHMENT_NOT_FOUND', message: 'File not found.' });
    });

    try {
      await this.audit.record(this.prisma, {
        actorType: 'STAFF',
        actorId: actor.id,
        action: 'complaint.attachment_downloaded',
        entityType: 'complaint',
        entityId: complaintId,
        after: { attachmentId: file.id, sha256: file.sha256 },
        meta,
      });
    } catch (error) {
      stream.destroy();
      throw error;
    }

    return {
      name: file.originalName,
      mediaType: file.mediaType,
      sizeBytes: file.sizeBytes,
      stream,
    };
  }
}
