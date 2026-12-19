import type { ReadStream } from 'node:fs';
import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import type { Prisma } from '../../generated/prisma/index.js';
import { AuditService } from '../audit/audit.service.js';
import { actorNames } from '../audit/audit-query.service.js';
import type { StaffPrincipal } from '../auth/auth.decorators.js';
import { ASSIGNABLE_ROLES, IDENTITY_HIDDEN_ROLES, NOTE_WRITERS } from '../auth/permissions.js';
import { pageWindow } from '../common/paging.js';
import type { RequestMeta } from '../common/request-meta.js';
import { validationFailed } from '../common/validation.js';
import { PrismaService } from '../prisma/prisma.service.js';
import type { CaseActionDto } from './dto/case-action.dto.js';
import type { ListComplaintsDto } from './dto/list-complaints.dto.js';
import type {
  Page,
  StaffComplaintDetail,
  StaffComplaintListItem,
  StaffPersonRef,
  StaffWorkUnitRef,
} from './dto/staff-complaint-views.js';
import { EvidenceStore } from './evidence-store.js';
import {
  ACTION_RULES,
  allowedActions,
  canTake,
  CASE_ACTIONS,
  type CaseAction,
} from './workflow.js';

const SUMMARY_LENGTH = 140;

const listInclude = {
  tipTypes: { include: { category: true }, orderBy: { category: { sortOrder: 'asc' } } },
  workUnit: true,
  responsibleUnit: true,
  assignee: { select: { id: true, fullName: true } },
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
    responsibleUnit: complaint.responsibleUnit ? workUnitRef(complaint.responsibleUnit) : null,
    assignee: complaint.assignee ? personRef(complaint.assignee) : null,
  };
}

const personRef = (user: { id: string; fullName: string }): StaffPersonRef => ({
  id: user.id,
  name: user.fullName,
});

/**
 * The cases a staff member may see: investigators only those assigned to them, supervisors those
 * of their work unit, everyone else (officers, administrators, auditors) all of them.
 */
export function caseScope(actor: StaffPrincipal): Prisma.ComplaintWhereInput {
  if (actor.role === 'INVESTIGATOR') return { assigneeId: actor.id };
  if (actor.role === 'SUPERVISOR') {
    return actor.workUnitId
      ? { OR: [{ responsibleUnitId: actor.workUnitId }, { assigneeId: actor.id }] }
      : { assigneeId: actor.id };
  }
  return {};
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

  async list(
    query: ListComplaintsDto,
    actor: StaffPrincipal,
  ): Promise<Page<StaffComplaintListItem>> {
    const filters: Prisma.ComplaintWhereInput = {};
    const where: Prisma.ComplaintWhereInput = { AND: [caseScope(actor), filters] };
    if (query.status) filters.status = query.status;
    if (query.channel) filters.channel = query.channel;
    if (query.workUnitId) filters.workUnitId = query.workUnitId;
    if (query.tipTypeId) filters.tipTypes = { some: { categoryId: query.tipTypeId } };
    if (query.q) {
      const text = { contains: query.q, mode: 'insensitive' as const };
      filters.OR = [{ referenceNumber: text }, { description: text }, { suspectNames: text }];
    }
    if (query.assignee === 'me') filters.assigneeId = actor.id;
    if (query.assignee === 'none') filters.assigneeId = null;
    if (query.responsibleUnitId) filters.responsibleUnitId = query.responsibleUnitId;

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
    const complaint = await this.prisma.complaint.findFirst({
      where: { AND: [{ id }, caseScope(actor)] },
      include: {
        ...listInclude,
        suspectWorkUnit: true,
        attachments: { orderBy: { createdAt: 'asc' } },
        notes: {
          orderBy: { createdAt: 'asc' },
          include: { author: { select: { id: true, fullName: true } } },
        },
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

    const identityHidden = IDENTITY_HIDDEN_ROLES.includes(actor.role);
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
      complainant:
        complaint.isAnonymous || identityHidden
          ? null
          : {
              name: complaint.complainantName,
              phone: complaint.complainantPhone,
              email: complaint.complainantEmail,
              preferredContact: complaint.preferredContact,
              smsConsent: complaint.smsConsent,
            },
      preferredLanguage: complaint.preferredLanguage,
      identityHidden,
      resolution: {
        summary: complaint.resolutionSummary,
        response: complaint.publicResponse,
        resolvedAt: complaint.resolvedAt?.toISOString() ?? null,
        closedAt: complaint.closedAt?.toISOString() ?? null,
      },
      notes: complaint.notes.map((note) => ({
        id: note.id,
        action: isCaseAction(note.action) ? note.action : null,
        body: note.body,
        author: personRef(note.author),
        createdAt: note.createdAt.toISOString(),
      })),
      allowedActions: allowedActions(actor, complaint),
      canAddNote: NOTE_WRITERS.includes(actor.role),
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
      where: { id: attachmentId, complaintId, complaint: caseScope(actor) },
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

  /**
   * One workflow step. The step is checked against the case's status at that moment, so two
   * people acting at once cannot both move it (the second gets 409).
   */
  async act(
    id: string,
    dto: CaseActionDto,
    actor: StaffPrincipal,
    meta: RequestMeta,
  ): Promise<{ status: string }> {
    const rule = ACTION_RULES[dto.action];
    const complaint = await this.prisma.complaint.findFirst({
      where: { AND: [{ id }, caseScope(actor)] },
      select: { id: true, status: true, assigneeId: true, responsibleUnitId: true },
    });
    if (!complaint) throw notFound();
    if (!canTake(actor, complaint, dto.action)) {
      if (!rule.from.includes(complaint.status)) {
        throw new ConflictException({
          code: 'CASE_STATUS_CHANGED',
          message: 'The case has moved on since you opened it. Reload it and try again.',
        });
      }
      throw new ForbiddenException({
        code: 'FORBIDDEN',
        message: 'You cannot do this on this case.',
      });
    }

    const errors: Record<string, string[]> = {};
    if (rule.noteRequired && !dto.note) errors.note = ['Give the reason'];
    const data: Prisma.ComplaintUncheckedUpdateInput = {
      status: rule.to,
      statusChangedAt: new Date(),
    };

    if (dto.action === 'assign') {
      await this.checkAssignment(dto, actor, errors);
      data.responsibleUnitId = dto.workUnitId;
      data.assigneeId = dto.assigneeId;
    }
    if (dto.action === 'propose') {
      if (!dto.summary) errors.summary = ['Write what was found and what was done'];
      if (!dto.response) errors.response = ['Write the response the complainant will see'];
      data.resolutionSummary = dto.summary;
      data.publicResponse = dto.response;
    }
    if (dto.action === 'reject' || dto.action === 'mark_duplicate') {
      data.publicResponse = dto.response ?? null;
    }
    if (dto.action === 'approve') data.resolvedAt = new Date();
    if (dto.action === 'close') data.closedAt = new Date();
    if (dto.action === 'reopen') {
      data.resolvedAt = null;
      data.closedAt = null;
    }
    if (Object.keys(errors).length > 0) throw validationFailed(errors);

    await this.prisma.$transaction(async (tx) => {
      const moved = await tx.complaint.updateMany({
        where: { id, status: complaint.status },
        data,
      });
      if (moved.count === 0) {
        throw new ConflictException({
          code: 'CASE_STATUS_CHANGED',
          message: 'The case has moved on since you opened it. Reload it and try again.',
        });
      }
      if (dto.note) {
        await tx.complaintNote.create({
          data: { complaintId: id, authorId: actor.id, action: dto.action, body: dto.note },
        });
      }
      await this.audit.record(tx, {
        actorType: 'STAFF',
        actorId: actor.id,
        action: dto.action === 'assign' ? 'complaint.assigned' : 'complaint.status_changed',
        entityType: 'complaint',
        entityId: id,
        before: {
          status: complaint.status,
          assigneeId: complaint.assigneeId,
          responsibleUnitId: complaint.responsibleUnitId,
        },
        after: {
          step: dto.action,
          status: rule.to,
          assigneeId: dto.action === 'assign' ? (dto.assigneeId ?? null) : complaint.assigneeId,
          responsibleUnitId:
            dto.action === 'assign' ? (dto.workUnitId ?? null) : complaint.responsibleUnitId,
        },
        meta,
      });
    });
    return { status: rule.to };
  }

  /** Supervisors assign within their own unit; the investigator must belong to the chosen unit. */
  private async checkAssignment(
    dto: CaseActionDto,
    actor: StaffPrincipal,
    errors: Record<string, string[]>,
  ): Promise<void> {
    if (!dto.workUnitId) errors.workUnitId = ['Choose the responsible work unit'];
    if (!dto.assigneeId) errors.assigneeId = ['Choose who will investigate'];
    if (!dto.workUnitId || !dto.assigneeId) return;
    if (actor.role === 'SUPERVISOR' && dto.workUnitId !== actor.workUnitId) {
      errors.workUnitId = ['You can assign only within your own work unit'];
      return;
    }
    const [unit, assignee] = await Promise.all([
      this.prisma.workUnit.findFirst({ where: { id: dto.workUnitId, isActive: true } }),
      this.prisma.staffUser.findFirst({
        where: {
          id: dto.assigneeId,
          isActive: true,
          role: { in: ASSIGNABLE_ROLES },
          workUnitId: dto.workUnitId,
        },
      }),
    ]);
    if (!unit) errors.workUnitId = ['Choose an active work unit'];
    if (!assignee) errors.assigneeId = ['Choose an investigator or supervisor of that work unit'];
  }

  /** An internal note (BR-08). The text stays on the case; the audit log records only that it was added. */
  async addNote(id: string, body: string, actor: StaffPrincipal, meta: RequestMeta): Promise<void> {
    if (!NOTE_WRITERS.includes(actor.role)) {
      throw new ForbiddenException({ code: 'FORBIDDEN', message: 'You cannot add notes.' });
    }
    if (!body) throw validationFailed({ body: ['Write the note'] });
    const complaint = await this.prisma.complaint.findFirst({
      where: { AND: [{ id }, caseScope(actor)] },
      select: { id: true },
    });
    if (!complaint) throw notFound();
    await this.prisma.$transaction(async (tx) => {
      const note = await tx.complaintNote.create({
        data: { complaintId: id, authorId: actor.id, body },
      });
      await this.audit.record(tx, {
        actorType: 'STAFF',
        actorId: actor.id,
        action: 'complaint.note_added',
        entityType: 'complaint',
        entityId: id,
        after: { noteId: note.id },
        meta,
      });
    });
  }

  /** Who a case can be assigned to in a work unit. Supervisors see only their own unit. */
  async assignees(workUnitId: string, actor: StaffPrincipal): Promise<StaffPersonRef[]> {
    if (actor.role === 'SUPERVISOR' && workUnitId !== actor.workUnitId) {
      throw new BadRequestException({
        code: 'OTHER_WORK_UNIT',
        message: 'You can assign only within your own work unit.',
      });
    }
    const users = await this.prisma.staffUser.findMany({
      where: { workUnitId, isActive: true, role: { in: ASSIGNABLE_ROLES } },
      select: { id: true, fullName: true },
      orderBy: [{ fullName: 'asc' }, { id: 'asc' }],
    });
    return users.map(personRef);
  }
}

function isCaseAction(value: string | null): value is CaseAction {
  return value !== null && (CASE_ACTIONS as readonly string[]).includes(value);
}
