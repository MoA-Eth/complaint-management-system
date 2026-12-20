import type { ReadStream } from 'node:fs';
import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import type {
  ComplaintStatus,
  NotificationKind,
  Prisma,
  Priority,
} from '../../generated/prisma/index.js';
import { AuditService } from '../audit/audit.service.js';
import { actorNames } from '../audit/audit-query.service.js';
import type { StaffPrincipal } from '../auth/auth.decorators.js';
import { CASE_MANAGERS, IDENTITY_HIDDEN_ROLES, NOTE_WRITERS } from '../auth/permissions.js';
import { addisDayStart, DAY_MS } from '../common/addis-time.js';
import { pageWindow } from '../common/paging.js';
import type { RequestMeta } from '../common/request-meta.js';
import { validationFailed } from '../common/validation.js';
import { NotificationsService } from '../notifications/notifications.service.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { ServiceLevelsService } from '../service-levels/service-levels.service.js';
import type { CaseActionDto } from './dto/case-action.dto.js';
import type { ListComplaintsDto } from './dto/list-complaints.dto.js';
import type {
  Page,
  StaffComplaintDetail,
  StaffComplaintListItem,
  StaffPersonRef,
  StaffWorkUnitRef,
} from './dto/staff-complaint-views.js';
import type { UploadedEvidence } from './complaints.service.js';
import { cleanFileName, detectEvidenceKind } from './evidence-files.js';
import { EvidenceStore } from './evidence-store.js';
import { normalizeEthiopianMobile } from './phone.js';
import { FINISHED_STATUSES, isOverdue, overdueWhere } from './sla.js';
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
    priority: complaint.priority,
    dueAt: complaint.dueAt?.toISOString() ?? null,
    overdue: isOverdue(complaint, new Date()),
    slaPaused: complaint.slaPausedAt !== null,
    escalatedAt:
      complaint.escalatedAt && !FINISHED_STATUSES.includes(complaint.status)
        ? complaint.escalatedAt.toISOString()
        : null,
  };
}

const personRef = (user: { id: string; fullName: string }): StaffPersonRef => ({
  id: user.id,
  name: user.fullName,
});

/**
 * The cases a staff member may see: investigators only those assigned to them, everyone else
 * (officers, administrators, auditors) all of them.
 */
export function caseScope(actor: StaffPrincipal): Prisma.ComplaintWhereInput {
  if (actor.role === 'INVESTIGATOR') return { assigneeId: actor.id };
  return {};
}

/** A new target date: warnings and escalation start over. */
const NEW_TARGET_DATE = {
  slaWarnedAt: null,
  escalatedAt: null,
} satisfies Prisma.ComplaintUncheckedUpdateInput;

const NO_DECISION = {
  decisionOutcome: null,
  decisionActions: [],
  decisionReason: null,
  decidedAt: null,
  decidedById: null,
  referredTo: null,
} satisfies Prisma.ComplaintUncheckedUpdateInput;

/**
 * The executive decision: upheld with the actions to take, or not upheld, always with the reason.
 * The executive may also reword the response the complainant will see.
 */
function decision(
  dto: CaseActionDto,
  actor: StaffPrincipal,
  errors: Record<string, string[]>,
): Prisma.ComplaintUncheckedUpdateInput {
  const actions = [...new Set(dto.decisionActions ?? [])];
  if (!dto.outcome) errors.outcome = ['Choose the decision'];
  if (!dto.note) errors.note = ['Give the reason for the decision'];
  if (dto.outcome === 'UPHELD' && actions.length === 0) {
    errors.decisionActions = ['Choose at least one action'];
  }
  const referring = dto.outcome === 'UPHELD' && actions.includes('EXTERNAL_REFERRAL');
  if (referring && !dto.referredTo) errors.referredTo = ['Say who the case is referred to'];
  return {
    decisionOutcome: dto.outcome,
    decisionActions: dto.outcome === 'UPHELD' ? actions : [],
    decisionReason: dto.note,
    decidedAt: new Date(),
    decidedById: actor.id,
    referredTo: referring ? dto.referredTo : null,
    ...(dto.response ? { publicResponse: dto.response } : {}),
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
    private readonly levels: ServiceLevelsService,
    private readonly notifications: NotificationsService,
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
      // Who reported it, for those allowed to see it. Confidential reports keep the name, so
      // they are found too; anonymous ones have nothing to match.
      if (!IDENTITY_HIDDEN_ROLES.includes(actor.role)) {
        const phone = normalizeEthiopianMobile(query.q);
        filters.OR.push(
          { complainantName: text },
          { complainantEmail: text },
          phone ? { complainantPhone: phone } : { complainantPhone: text },
        );
      }
    }
    if (query.from || query.to) {
      filters.receivedAt = {
        ...(query.from ? { gte: addisDayStart(query.from) } : {}),
        ...(query.to ? { lt: new Date(addisDayStart(query.to).getTime() + DAY_MS) } : {}),
      };
    }
    if (query.assignee === 'me') filters.assigneeId = actor.id;
    if (query.assignee === 'none') filters.assigneeId = null;
    if (query.responsibleUnitId) filters.responsibleUnitId = query.responsibleUnitId;
    if (query.priority) filters.priority = query.priority;
    if (query.due === 'overdue') Object.assign(filters, overdueWhere(new Date()));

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
        decidedBy: { select: { id: true, fullName: true } },
        attachments: {
          orderBy: { createdAt: 'asc' },
          include: { uploadedBy: { select: { id: true, fullName: true } } },
        },
        replies: { orderBy: { createdAt: 'asc' } },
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
        addedAt: file.createdAt.toISOString(),
        uploadedBy: file.uploadedBy ? personRef(file.uploadedBy) : null,
      })),
      canAddFiles: canAddFiles(actor, complaint),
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
      decision:
        complaint.decisionOutcome && complaint.decidedAt
          ? {
              outcome: complaint.decisionOutcome,
              actions: complaint.decisionActions,
              reason: complaint.decisionReason,
              referredTo: complaint.referredTo,
              decidedAt: complaint.decidedAt.toISOString(),
              decidedBy: complaint.decidedBy ? personRef(complaint.decidedBy) : null,
            }
          : null,
      notes: complaint.notes.map((note) => ({
        id: note.id,
        action: isCaseAction(note.action) ? note.action : null,
        body: note.body,
        author: personRef(note.author),
        createdAt: note.createdAt.toISOString(),
      })),
      infoRequest: complaint.status === 'AWAITING_INFORMATION' ? complaint.infoRequest : null,
      replies: complaint.replies.map((reply) => ({
        id: reply.id,
        question: reply.question,
        body: reply.body,
        createdAt: reply.createdAt.toISOString(),
      })),
      allowedActions: allowedActions(actor, complaint),
      canAddNote: NOTE_WRITERS.includes(actor.role),
      canSetPriority:
        CASE_MANAGERS.includes(actor.role) &&
        complaint.status !== 'SUBMITTED' &&
        !FINISHED_STATUSES.includes(complaint.status),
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
    let to = rule.to;
    const complaint = await this.prisma.complaint.findFirst({
      where: { AND: [{ id }, caseScope(actor)] },
      select: {
        id: true,
        status: true,
        assigneeId: true,
        responsibleUnitId: true,
        priority: true,
        receivedAt: true,
        dueAt: true,
        slaPausedAt: true,
        referenceNumber: true,
        decisionActions: true,
      },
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
    if (dto.action === 'resolve' && complaint.decisionActions.includes('EXTERNAL_REFERRAL')) {
      to = 'REFERRED';
    }
    const data: Prisma.ComplaintUncheckedUpdateInput = { status: to, statusChangedAt: new Date() };

    // The case is handled where the investigator works.
    let handlingUnitId = complaint.responsibleUnitId;
    if (dto.action === 'assign') {
      handlingUnitId = await this.checkAssignment(dto, errors);
      data.responsibleUnitId = handlingUnitId;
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
    if (dto.action === 'decide') Object.assign(data, decision(dto, actor, errors));
    // The target date (BRD section 11): set at registration, stopped while waiting for
    // information, and started again from today when a case is reopened.
    const now = new Date();
    if (dto.action === 'register') {
      if (dto.priority) {
        data.priority = dto.priority;
        data.dueAt = await this.levels.dueDate(this.prisma, dto.priority, complaint.receivedAt);
      } else {
        errors.priority = ['Choose a priority'];
      }
    }
    if (dto.action === 'await_info') {
      if (!dto.response) errors.response = ['Write what you need from the complainant'];
      data.slaPausedAt = now;
      data.infoRequest = dto.response;
    }
    if (dto.action === 'resume') data.infoRequest = null;
    if (dto.action === 'resume' && complaint.slaPausedAt) {
      data.slaPausedAt = null;
      Object.assign(data, NEW_TARGET_DATE);
      if (complaint.dueAt) {
        data.dueAt = new Date(
          complaint.dueAt.getTime() + (now.getTime() - complaint.slaPausedAt.getTime()),
        );
      }
    }
    if (dto.action === 'reopen') {
      data.slaPausedAt = null;
      Object.assign(data, NEW_TARGET_DATE);
      data.dueAt = await this.levels.dueDate(this.prisma, complaint.priority ?? 'MEDIUM', now);
    }
    if (dto.action === 'resolve') data.resolvedAt = now;
    if (dto.action === 'close') data.closedAt = now;
    if (dto.action === 'reopen') {
      data.resolvedAt = null;
      data.closedAt = null;
      // A reopened case goes through the decision again.
      Object.assign(data, NO_DECISION);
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
          status: to,
          assigneeId: dto.action === 'assign' ? (dto.assigneeId ?? null) : complaint.assigneeId,
          responsibleUnitId: handlingUnitId,
        },
        meta,
      });
      await this.announce(tx, dto, complaint, actor.id);
    });
    return { status: to };
  }

  /**
   * The case goes to an active investigator. Returns the investigator's department, which becomes
   * the case's handling unit.
   */
  private async checkAssignment(
    dto: CaseActionDto,
    errors: Record<string, string[]>,
  ): Promise<string | null> {
    if (!dto.assigneeId) {
      errors.assigneeId = ['Choose who will investigate'];
      return null;
    }
    const assignee = await this.prisma.staffUser.findFirst({
      where: { id: dto.assigneeId, isActive: true, role: 'INVESTIGATOR' },
      select: { workUnitId: true },
    });
    if (!assignee) {
      errors.assigneeId = ['Choose an active investigator'];
      return null;
    }
    return assignee.workUnitId;
  }

  /** Tell the people who need to act next (BRD section 12). */
  private async announce(
    tx: Prisma.TransactionClient,
    dto: CaseActionDto,
    complaint: { id: string; referenceNumber: string; assigneeId: string | null },
    actorId: string,
  ): Promise<void> {
    const notify = (recipients: (string | null | undefined)[], kind: NotificationKind) =>
      this.notifications.notify(tx, recipients, kind, complaint, actorId);
    switch (dto.action) {
      case 'assign':
        return notify([dto.assigneeId], 'ASSIGNED');
      case 'propose':
        return notify(await this.notifications.caseManagers(tx), 'RESOLUTION_PROPOSED');
      case 'forward':
        return notify(await this.notifications.executives(tx), 'AWAITING_DECISION');
      case 'decide':
        return notify(await this.notifications.caseManagers(tx), 'DECISION_MADE');
      case 'more_investigation':
        return notify([complaint.assigneeId], 'MORE_INVESTIGATION');
      case 'resolve':
        return notify([complaint.assigneeId], 'RESOLUTION_APPROVED');
      case 'return':
        return notify([complaint.assigneeId], 'SENT_BACK');
      case 'reopen':
        return notify([complaint.assigneeId], 'REOPENED');
      default:
        return undefined;
    }
  }

  /**
   * A new priority for a registered, open case. The target date is worked out again from the
   * day the case was received (or reopened), keeping any pause for information.
   */
  async setPriority(
    id: string,
    priority: Priority,
    actor: StaffPrincipal,
    meta: RequestMeta,
  ): Promise<{ priority: string; dueAt: string | null }> {
    const complaint = await this.prisma.complaint.findFirst({
      where: { AND: [{ id }, caseScope(actor)] },
      select: { id: true, status: true, priority: true, dueAt: true, receivedAt: true },
    });
    if (!complaint) throw notFound();
    if (complaint.status === 'SUBMITTED' || FINISHED_STATUSES.includes(complaint.status)) {
      throw new ConflictException({
        code: 'PRIORITY_NOT_OPEN',
        message: 'Priority can be changed only on a registered case that is still open.',
      });
    }
    // A reopened case counts from the reopening, as the reopen step set it.
    const from =
      complaint.status === 'REOPENED'
        ? await this.reopenedAt(id, complaint.receivedAt)
        : complaint.receivedAt;
    const dueAt = await this.levels.dueDate(this.prisma, priority, from);
    await this.prisma.$transaction(async (tx) => {
      await tx.complaint.update({ where: { id }, data: { priority, dueAt, ...NEW_TARGET_DATE } });
      await this.audit.record(tx, {
        actorType: 'STAFF',
        actorId: actor.id,
        action: 'complaint.priority_changed',
        entityType: 'complaint',
        entityId: id,
        before: { priority: complaint.priority, dueAt: complaint.dueAt?.toISOString() ?? null },
        after: { priority, dueAt: dueAt.toISOString() },
        meta,
      });
    });
    return { priority, dueAt: dueAt.toISOString() };
  }

  /** When the case was last reopened, from its history. */
  private async reopenedAt(id: string, fallback: Date): Promise<Date> {
    const entry = await this.prisma.auditLog.findFirst({
      where: {
        entityType: 'complaint',
        entityId: id,
        action: 'complaint.status_changed',
        after: { path: ['step'], equals: 'reopen' },
      },
      orderBy: { id: 'desc' },
      select: { occurredAt: true },
    });
    return entry?.occurredAt ?? fallback;
  }

  /**
   * Files the investigator (or a complaint officer) adds while working the case: interview
   * records, photos, documents. Checked like the reporter's files and kept beside them; each one
   * is audited.
   */
  async addFiles(
    id: string,
    files: UploadedEvidence[],
    actor: StaffPrincipal,
    meta: RequestMeta,
  ): Promise<void> {
    const complaint = await this.prisma.complaint.findFirst({
      where: { AND: [{ id }, caseScope(actor)] },
      select: { id: true, status: true, assigneeId: true },
    });
    if (!complaint) throw notFound();
    if (!canAddFiles(actor, complaint)) {
      throw new ForbiddenException({
        code: 'FORBIDDEN',
        message: 'Files can be added only while the case is being handled.',
      });
    }
    if (files.length === 0) throw validationFailed({ files: ['Choose at least one file'] });
    for (const file of files) {
      if (file.size === 0 || !detectEvidenceKind(file.buffer, cleanFileName(file.originalname))) {
        throw new BadRequestException({
          code: 'VALIDATION_FAILED',
          message: 'Check the files.',
          errors: {
            files: [
              `${cleanFileName(file.originalname)} must be a PDF, JPG, PNG or Word (.docx) file`,
            ],
          },
        });
      }
    }

    const stored: { storageKey: string }[] = [];
    try {
      const saved: {
        name: string;
        mediaType: string;
        size: number;
        sha256: string;
        storageKey: string;
      }[] = [];
      for (const file of files) {
        const name = cleanFileName(file.originalname);
        const mediaType =
          detectEvidenceKind(file.buffer, name)?.mediaType ?? 'application/octet-stream';
        const result = await this.store.save(file.buffer);
        stored.push(result);
        saved.push({ name, mediaType, size: file.size, ...result });
      }
      await this.prisma.$transaction(async (tx) => {
        for (const file of saved) {
          const created = await tx.complaintAttachment.create({
            data: {
              complaintId: id,
              originalName: file.name,
              mediaType: file.mediaType,
              sizeBytes: file.size,
              sha256: file.sha256,
              storageKey: file.storageKey,
              uploadedById: actor.id,
            },
          });
          await this.audit.record(tx, {
            actorType: 'STAFF',
            actorId: actor.id,
            action: 'complaint.attachment_added',
            entityType: 'complaint',
            entityId: id,
            after: { attachmentId: created.id, sha256: created.sha256 },
            meta,
          });
        }
      });
    } catch (error) {
      await Promise.all(stored.map((file) => this.store.remove(file.storageKey).catch(() => {})));
      throw error;
    }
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

  /** Who a case can be assigned to: every active investigator. */
  async assignees(): Promise<StaffPersonRef[]> {
    const users = await this.prisma.staffUser.findMany({
      where: { isActive: true, role: 'INVESTIGATOR' },
      select: { id: true, fullName: true },
      orderBy: [{ fullName: 'asc' }, { id: 'asc' }],
    });
    return users.map(personRef);
  }
}

/**
 * The investigator on their own case, or a complaint officer, while the case is registered and
 * not yet finished.
 */
function canAddFiles(
  actor: StaffPrincipal,
  complaint: { status: ComplaintStatus; assigneeId: string | null },
): boolean {
  if (complaint.status === 'SUBMITTED' || FINISHED_STATUSES.includes(complaint.status)) {
    return false;
  }
  return complaint.assigneeId === actor.id || CASE_MANAGERS.includes(actor.role);
}

function isCaseAction(value: string | null): value is CaseAction {
  return value !== null && (CASE_ACTIONS as readonly string[]).includes(value);
}
