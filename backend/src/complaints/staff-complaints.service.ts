import type { ReadStream } from 'node:fs';
import {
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
  StaffRole,
} from '../../generated/prisma/index.js';
import { AuditService } from '../audit/audit.service.js';
import { actorNames } from '../audit/audit-query.service.js';
import type { StaffPrincipal } from '../auth/auth.decorators.js';
import { can, CASE_MANAGERS } from '../auth/permissions.js';
import { RolePermissionsService } from '../auth/role-permissions.service.js';
import { addisDayStart, DAY_MS } from '../common/addis-time.js';
import { pageWindow } from '../common/paging.js';
import type { RequestMeta } from '../common/request-meta.js';
import { validationFailed } from '../common/validation.js';
import { NotificationsService } from '../notifications/notifications.service.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { ServiceLevelsService } from '../service-levels/service-levels.service.js';
import type { CaseActionDto, GiveOpinionDto } from './dto/case-action.dto.js';
import type { DecisionResponseDto } from './dto/decision-response.dto.js';
import type { ListComplaintsDto } from './dto/list-complaints.dto.js';
import type {
  Page,
  StaffComplaintDetail,
  StaffComplaintListItem,
  StaffPersonRef,
  CommitteeCandidate,
  StaffWorkUnitRef,
} from './dto/staff-complaint-views.js';
import type { UploadedEvidence } from './complaints.service.js';
import { EvidencePolicy } from './evidence-policy.js';
import { ComplainantUpdates } from './complainant-updates.js';
import { pendingAppealWhere } from './appeal.js';
import { EvidenceStore } from './evidence-store.js';
import { normalizeEthiopianMobile } from './phone.js';
import { generateTrackingCode, hashTrackingCode, trackingLookup } from './tracking-code.js';
import { dueSoonWhere, dueTodayWhere, FINISHED_STATUSES, isOverdue, overdueWhere } from './sla.js';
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
  _count: { select: { members: true } },
} as const satisfies Prisma.ComplaintInclude;

type ListRow = Prisma.ComplaintGetPayload<{ include: typeof listInclude }>;

const workUnitRef = (unit: { id: string; nameEn: string; nameAm: string | null }) =>
  ({ id: unit.id, name: { en: unit.nameEn, am: unit.nameAm } }) satisfies StaffWorkUnitRef;

const isFileLabelList = (value: unknown, fileCount: number): value is string[] =>
  Array.isArray(value) &&
  value.length === fileCount &&
  value.every(
    (label: unknown): label is string => typeof label === 'string' && label.length <= 500,
  );

function summarize(text: string): string {
  const flat = text.replace(/\s+/g, ' ').trim();
  return flat.length <= SUMMARY_LENGTH ? flat : `${flat.slice(0, SUMMARY_LENGTH - 1).trimEnd()}…`;
}

function listItem(complaint: ListRow, isCommitteeMember = false): StaffComplaintListItem {
  return {
    id: complaint.id,
    referenceNumber: complaint.referenceNumber,
    summary: summarize(complaint.description),
    status: complaint.status,
    channel: complaint.channel,
    kind: complaint.kind,
    receivedAt: complaint.receivedAt.toISOString(),
    isAnonymous: complaint.isAnonymous,
    tipTypes: complaint.tipTypes.map(({ category }) => ({
      id: category.id,
      name: { en: category.nameEn, am: category.nameAm },
      isSensitive: category.isSensitive,
      committeeByDefault: category.committeeByDefault,
    })),
    otherTipType: complaint.otherTipType,
    workUnit: complaint.workUnit ? workUnitRef(complaint.workUnit) : null,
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
    committeeSize: complaint._count.members,
    isCommitteeMember,
  };
}

const personRef = (user: { id: string; fullName: string }): StaffPersonRef => ({
  id: user.id,
  name: user.fullName,
});

/** Cases this person leads (as the case officer or committee chairman) or sits on the committee of. */
const mine = (actor: StaffPrincipal): Prisma.ComplaintWhereInput => ({
  OR: [{ assigneeId: actor.id }, { members: { some: { staffId: actor.id } } }],
});

/**
 * The cases a staff member may see: every case with the READ_ALL_CASES permission, otherwise
 * only cases they lead or sit on the committee of (members give their opinion on the case page).
 */
export function caseScope(actor: StaffPrincipal): Prisma.ComplaintWhereInput {
  return can(actor, 'READ_ALL_CASES') ? {} : mine(actor);
}

/** Members can give or change their opinion until a senior manager decides. */
const OPINION_STATUSES: ComplaintStatus[] = [
  'ASSIGNED',
  'UNDER_INVESTIGATION',
  'AWAITING_INFORMATION',
  'RESOLUTION_PROPOSED',
  'AWAITING_DECISION',
  'REOPENED',
];

const committeeView = (member: {
  staff: { id: string; fullName: string; role: StaffRole; jobTitle: string | null };
}): CommitteeCandidate => ({
  id: member.staff.id,
  name: member.staff.fullName,
  role: member.staff.role,
  jobTitle: member.staff.jobTitle,
});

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
 * The senior managers' decision: upheld with the actions to take, or not upheld, always with the reason.
 * The senior manager may also reword the response the complainant will see.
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

/**
 * What a case step changed besides its status, for the audit log: the priority and target date,
 * the decision, and whether the clock stopped. Written text stays on the case; the log only says
 * that it was given.
 */
function stepDetails(
  data: Prisma.ComplaintUncheckedUpdateInput,
  dto: CaseActionDto,
): Prisma.InputJsonObject {
  const details: Record<string, Prisma.InputJsonValue | null> = {};
  if ((dto.action === 'register' || dto.action === 'assign') && dto.priority) {
    details.priority = dto.priority;
  }
  if (data.dueAt instanceof Date) details.dueAt = data.dueAt.toISOString();
  if (data.slaPausedAt instanceof Date) details.clockStopped = true;
  if (data.slaPausedAt === null && dto.action !== 'reopen') details.clockStopped = false;
  if (dto.action === 'decide') {
    details.outcome = dto.outcome ?? null;
    const actions = dto.outcome === 'UPHELD' ? [...new Set(dto.decisionActions ?? [])] : [];
    details.decisionActions = actions;
    if (actions.includes('EXTERNAL_REFERRAL')) details.referred = true;
  }
  if (dto.note) details.noteWritten = true;
  if (dto.response) details.messageToComplainant = true;
  if (dto.summary) details.findingsWritten = true;
  return details;
}

const notFound = () =>
  new NotFoundException({ code: 'COMPLAINT_NOT_FOUND', message: 'Tip not found.' });

/** Reports as staff see them: every answer, the reporter's identity and the evidence files. */
@Injectable()
export class StaffComplaintsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly store: EvidenceStore,
    private readonly levels: ServiceLevelsService,
    private readonly notifications: NotificationsService,
    private readonly evidencePolicy: EvidencePolicy,
    private readonly complainantUpdates: ComplainantUpdates,
    private readonly permissions: RolePermissionsService,
  ) {}

  async list(
    query: ListComplaintsDto,
    actor: StaffPrincipal,
  ): Promise<Page<StaffComplaintListItem>> {
    const filters: Prisma.ComplaintWhereInput = {};
    const where: Prisma.ComplaintWhereInput = { AND: [caseScope(actor), filters] };
    if (query.status) filters.status = query.status;
    if (query.channel) filters.channel = query.channel;
    if (query.kind) filters.kind = query.kind;
    if (query.workUnitId) filters.workUnitId = query.workUnitId;
    if (query.tipTypeId) filters.tipTypes = { some: { categoryId: query.tipTypeId } };
    if (query.q) {
      const text = { contains: query.q, mode: 'insensitive' as const };
      filters.OR = [{ referenceNumber: text }, { description: text }, { suspectNames: text }];
      // Who reported it, for those allowed to see it. Confidential reports keep the name, so
      // they are found too; anonymous ones have nothing to match.
      if (can(actor, 'SEE_REPORTER_IDENTITY')) {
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
    if (query.assignee === 'me') filters.AND = [mine(actor)];
    if (query.assignee === 'none') filters.assigneeId = null;
    if (query.responsibleUnitId) filters.responsibleUnitId = query.responsibleUnitId;
    if (query.priority) filters.priority = query.priority;
    if (query.due === 'overdue') Object.assign(filters, overdueWhere(new Date()));
    if (query.due === 'soon') Object.assign(filters, dueSoonWhere(new Date()));
    if (query.due === 'today') Object.assign(filters, dueTodayWhere(new Date()));
    if (query.flag === 'awaiting_info') filters.infoRequest = { not: null };
    if (query.flag === 'appeal') Object.assign(filters, pendingAppealWhere);

    const [total, rows] = await this.prisma.$transaction([
      this.prisma.complaint.count({ where }),
      this.prisma.complaint.findMany({
        where,
        include: {
          ...listInclude,
          // Whether this person sits on the case committee, for the "Committee member" tag.
          members: { where: { staffId: actor.id }, select: { staffId: true } },
        },
        orderBy: [{ receivedAt: 'desc' }, { id: 'desc' }],
        ...pageWindow(query),
      }),
    ]);
    return {
      items: rows.map((row) => listItem(row, row.members.length > 0)),
      total,
      page: query.page,
      pageSize: query.pageSize,
    };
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
        feedback: { orderBy: { createdAt: 'asc' } },
        members: {
          orderBy: { createdAt: 'asc' },
          include: { staff: { select: { id: true, fullName: true, role: true, jobTitle: true } } },
        },
        notes: {
          orderBy: { createdAt: 'asc' },
          include: { author: { select: { id: true, fullName: true } } },
        },
        decisionResponses: {
          orderBy: { recordedAt: 'asc' },
          include: { recordedBy: { select: { id: true, fullName: true } } },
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

    // A committee member works on the case, so an auditor on the committee sees who reported it.
    const isCommitteeMember = complaint.members.some((member) => member.staffId === actor.id);
    const isCommitteeChairman = complaint.assigneeId === actor.id && complaint.members.length > 0;
    const identityHidden = !can(actor, 'SEE_REPORTER_IDENTITY') && !isCommitteeMember;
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
        label: file.label,
        mediaType: file.mediaType,
        sizeBytes: file.sizeBytes,
        sha256: file.sha256,
        addedAt: file.createdAt.toISOString(),
        uploadedBy: file.uploadedBy ? personRef(file.uploadedBy) : null,
      })),
      canAddFiles: canAddFiles(actor, complaint, isCommitteeMember),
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
      decisionRecommendation: complaint.decisionRecommendation,
      resolution: {
        summary: complaint.resolutionSummary,
        response: complaint.publicResponse,
        resolvedAt: complaint.resolvedAt?.toISOString() ?? null,
        closedAt: complaint.closedAt?.toISOString() ?? null,
      },
      appeal: complaint.appealedAt && {
        appealedAt: complaint.appealedAt.toISOString(),
        reason: complaint.appealReason,
        response: complaint.appealResponse,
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
      decisionResponses: complaint.decisionResponses.map((response) => ({
        id: response.id,
        decisionTaken: response.decisionTaken,
        decisionDate: response.decisionDate.toISOString().slice(0, 10),
        remark: response.remark,
        recordedAt: response.recordedAt.toISOString(),
        recordedBy: personRef(response.recordedBy),
      })),
      notes: complaint.notes.map((note) => ({
        id: note.id,
        action: isCaseAction(note.action) ? note.action : null,
        body: note.body,
        author: personRef(note.author),
        createdAt: note.createdAt.toISOString(),
      })),
      infoRequest: complaint.infoRequest,
      replies: complaint.replies.map((reply) => ({
        id: reply.id,
        question: reply.question,
        body: reply.body,
        createdAt: reply.createdAt.toISOString(),
      })),
      feedback: complaint.feedback.map((entry) => ({
        id: entry.id,
        rating: entry.rating,
        comment: entry.comment,
        createdAt: entry.createdAt.toISOString(),
      })),
      allowedActions: allowedActions(actor, complaint),
      canAddNote: isCommitteeChairman || (can(actor, 'ADD_NOTES') && !isCommitteeMember),
      committee: complaint.members.map((member) => ({
        ...committeeView(member),
        opinion: member.opinion,
        opinionNote: member.opinionNote,
        opinionAt: member.opinionAt?.toISOString() ?? null,
      })),
      isCommitteeMember,
      canGiveOpinion: isCommitteeChairman && OPINION_STATUSES.includes(complaint.status),
      canReissueTrackingCode: CASE_MANAGERS.includes(actor.role),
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
        infoRequest: true,
        decidedAt: true,
        appealedAt: true,
        appealResponse: true,
        publicResponse: true,
        assigneeId: true,
        responsibleUnitId: true,
        priority: true,
        receivedAt: true,
        dueAt: true,
        slaPausedAt: true,
        referenceNumber: true,
        decisionActions: true,
        members: { select: { staffId: true } },
      },
    });
    if (!complaint) throw notFound();
    if (!canTake(actor, complaint, dto.action)) {
      if (!rule.from.includes(complaint.status) || (rule.when && !rule.when(complaint))) {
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
    // Reassigning (US-017): the reason is kept with the previous and new assignee.
    if (dto.action === 'assign' && complaint.assigneeId && !dto.note) {
      errors.note = ['Give the reason for reassigning'];
    }
    if (dto.action === 'resolve' && complaint.decisionActions.includes('EXTERNAL_REFERRAL')) {
      to = 'REFERRED';
    }
    const data: Prisma.ComplaintUncheckedUpdateInput = { status: to, statusChangedAt: new Date() };

    // The case is handled where the assignee works.
    let handlingUnitId = complaint.responsibleUnitId;
    const previousMembers = complaint.members.map((member) => member.staffId);
    let memberIds = previousMembers;
    if (dto.action === 'assign') {
      handlingUnitId = await this.checkAssignment(dto, errors, complaint.responsibleUnitId);
      data.responsibleUnitId = handlingUnitId;
      data.assigneeId = dto.assigneeId;
      memberIds = await this.checkCommittee(dto, errors);
    }
    if (dto.action === 'propose') {
      if (!dto.summary) errors.summary = ['Write what was found and what was done'];
      if (!dto.response) errors.response = ['Write the response the reporter will see'];
      data.resolutionSummary = dto.summary;
      data.publicResponse = dto.response;
    }
    if (dto.action === 'reject' || dto.action === 'mark_duplicate') {
      data.publicResponse = dto.response ?? null;
    }
    if (dto.action === 'decide') Object.assign(data, decision(dto, actor, errors));
    if (dto.action === 'uphold_appeal') {
      if (!dto.response) errors.response = ['Write the answer the reporter will see'];
      data.appealResponse = dto.response;
      data.closedAt = new Date();
    }
    // The target date (BRD section 11): set at registration, stopped while waiting for
    // information, and started again from today when a case is reopened.
    const now = new Date();
    // Assigning a new case classifies it too, so it needs the priority that classifying asks for.
    const classifies =
      dto.action === 'register' || (dto.action === 'assign' && complaint.status === 'SUBMITTED');
    if (classifies) {
      if (dto.priority) {
        data.priority = dto.priority;
        data.dueAt = await this.levels.dueDate(this.prisma, dto.priority, complaint.receivedAt);
      } else {
        errors.priority = ['Choose a priority'];
      }
    }
    if (dto.action === 'await_info') {
      if (!dto.response) errors.response = ['Write what you need from the reporter'];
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
    if (dto.action === 'resolve') {
      data.resolvedAt = now;
      if (to === 'CLOSED') data.closedAt = now;
      if (complaint.appealedAt && complaint.appealResponse === null) {
        data.appealResponse = complaint.publicResponse;
      }
    }
    if (dto.action === 'close') data.closedAt = now;
    if (dto.action === 'reopen') {
      data.resolvedAt = null;
      data.closedAt = null;
      // A reopened case goes through the decision again.
      Object.assign(data, NO_DECISION);
    }
    if (Object.keys(errors).length > 0) throw validationFailed(errors);

    const where: Prisma.ComplaintWhereInput = { id, status: complaint.status };
    if (dto.action === 'await_info') where.infoRequest = null;
    if (dto.action === 'resume') where.infoRequest = complaint.infoRequest;
    if (dto.action === 'decide' || dto.action === 'return' || dto.action === 'more_investigation') {
      where.decidedAt = null;
    }
    if (dto.action === 'uphold_appeal') {
      where.appealedAt = { not: null };
      where.appealResponse = null;
    }

    await this.prisma.$transaction(async (tx) => {
      const moved = await tx.complaint.updateMany({
        where,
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
      // A reopened or sent-back case is reviewed again: earlier opinions no longer apply.
      if (
        dto.action === 'reopen' ||
        dto.action === 'more_investigation' ||
        dto.action === 'return'
      ) {
        await tx.complaintMember.updateMany({
          where: { complaintId: id },
          data: { opinion: null, opinionNote: null, opinionAt: null },
        });
      }
      if (dto.action === 'assign') {
        await tx.complaintMember.deleteMany({
          where: { complaintId: id, staffId: { notIn: memberIds } },
        });
        await tx.complaintMember.createMany({
          data: memberIds
            .filter((staffId) => !previousMembers.includes(staffId))
            .map((staffId) => ({ complaintId: id, staffId, addedById: actor.id })),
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
          ...(dto.action === 'assign' ? { memberIds: previousMembers } : {}),
          ...(data.priority !== undefined ? { priority: complaint.priority } : {}),
          ...(data.dueAt !== undefined ? { dueAt: complaint.dueAt?.toISOString() ?? null } : {}),
        },
        after: {
          step: dto.action,
          status: to,
          assigneeId: dto.action === 'assign' ? (dto.assigneeId ?? null) : complaint.assigneeId,
          responsibleUnitId: handlingUnitId,
          ...(dto.action === 'assign' ? { memberIds } : {}),
          ...stepDetails(data, dto),
        },
        meta,
      });
      await this.announce(tx, dto, complaint, actor.id);
      if (dto.action === 'assign') {
        const added = memberIds.filter((staffId) => !previousMembers.includes(staffId));
        await this.notifications.notify(tx, added, 'COMMITTEE_ADDED', complaint, actor.id);
      }
    });
    // Told about like classifying: the reporter hears that the case was accepted.
    this.complainantUpdates.changed(id, classifies ? 'register' : dto.action);
    return { status: to };
  }

  /**
   * Individual cases go to active case officers; committees go to an active selected chairman.
   * Returns the assignee's department as the case's handling unit.
   */
  private async checkAssignment(
    dto: CaseActionDto,
    errors: Record<string, string[]>,
    fallbackUnitId: string | null,
  ): Promise<string | null> {
    if (!dto.assigneeId) {
      errors.assigneeId = ['Choose who will investigate'];
      return null;
    }
    // Committee payloads contain members besides the chairman; individual assignments go to officers.
    const committeeChair = (dto.memberIds?.length ?? 0) > 0;
    const assignee = await this.prisma.staffUser.findFirst({
      where: {
        id: dto.assigneeId,
        isActive: true,
        role: committeeChair ? { in: await this.committeeRoles() } : 'CASE_OFFICER',
      },
      select: { workUnitId: true },
    });
    if (!assignee) {
      errors.assigneeId = [
        committeeChair
          ? 'Choose an active committee member as chairman'
          : 'Choose an active case officer',
      ];
      return null;
    }
    return assignee.workUnitId ?? fallbackUnitId;
  }

  /**
   * The committee (US-016): active staff whose role may join committees (case officers and
   * auditors by default), not the lead, each once. None means one person handles the case.
   */
  private async checkCommittee(
    dto: CaseActionDto,
    errors: Record<string, string[]>,
  ): Promise<string[]> {
    const ids = [...new Set(dto.memberIds ?? [])].filter((id) => id !== dto.assigneeId);
    if (ids.length === 0) return [];
    const found = await this.prisma.staffUser.count({
      where: { id: { in: ids }, isActive: true, role: { in: await this.committeeRoles() } },
    });
    if (found !== ids.length) {
      errors.memberIds = ['Choose committee members from the people allowed to sit on committees'];
    }
    return ids;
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
        await notify([dto.assigneeId], 'ASSIGNED');
        // Team leads and senior managers follow who handles each case.
        return notify(
          (await this.notifications.leaders(tx)).filter((id) => id !== dto.assigneeId),
          'CASE_ASSIGNED',
        );
      case 'propose':
        await notify(await this.notifications.caseManagers(tx), 'RESOLUTION_PROPOSED');
        return notify(await this.notifications.seniorManagers(tx), 'AWAITING_DECISION');
      case 'forward':
      case 'submit_for_decision':
        return notify(await this.notifications.seniorManagers(tx), 'AWAITING_DECISION');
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
        message: 'Priority can be changed only on a classified case that is still open.',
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

  /**
   * A new tracking code for a complainant who lost theirs, after staff have checked who they are.
   * The old code stops working and any lock from wrong codes is lifted. The code is returned once
   * and never stored or logged in clear.
   */
  async reissueTrackingCode(
    id: string,
    actor: StaffPrincipal,
    meta: RequestMeta,
  ): Promise<{ referenceNumber: string; trackingCode: string }> {
    const complaint = await this.prisma.complaint.findFirst({
      where: { AND: [{ id }, caseScope(actor)] },
      select: { id: true, referenceNumber: true },
    });
    if (!complaint) throw notFound();
    const trackingCode = generateTrackingCode();
    const trackingCodeHash = await hashTrackingCode(trackingCode);
    await this.prisma.$transaction(async (tx) => {
      await tx.complaint.update({
        where: { id },
        data: {
          trackingCodeHash,
          trackingLookup: trackingLookup(trackingCode),
          trackingFailedAttempts: 0,
          trackingLockedUntil: null,
        },
      });
      await this.audit.record(tx, {
        actorType: 'STAFF',
        actorId: actor.id,
        action: 'complaint.tracking_code_reissued',
        entityType: 'complaint',
        entityId: id,
        after: { referenceNumber: complaint.referenceNumber },
        meta,
      });
    });
    return { referenceNumber: complaint.referenceNumber, trackingCode };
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
   * Files the case officer (or a team lead) adds while working the case: interview
   * records, photos, documents. Checked like the reporter's files and kept beside them; each one
   * is audited.
   */
  async addFiles(
    id: string,
    files: UploadedEvidence[],
    labelsJson: string | undefined,
    actor: StaffPrincipal,
    meta: RequestMeta,
  ): Promise<void> {
    const complaint = await this.prisma.complaint.findFirst({
      where: { AND: [{ id }, caseScope(actor)] },
      select: {
        id: true,
        status: true,
        assigneeId: true,
        members: { where: { staffId: actor.id }, select: { staffId: true } },
      },
    });
    if (!complaint) throw notFound();
    if (!canAddFiles(actor, complaint, complaint.members.length > 0)) {
      throw new ForbiddenException({
        code: 'FORBIDDEN',
        message: 'Files can be added only while the case is being handled.',
      });
    }
    if (files.length === 0) throw validationFailed({ files: ['Choose at least one file'] });
    let labels: unknown;
    try {
      labels = labelsJson ? JSON.parse(labelsJson) : files.map(() => '');
    } catch {
      throw validationFailed({ labels: ['Enter one label for each file'] });
    }
    if (!isFileLabelList(labels, files.length)) {
      throw validationFailed({ labels: ['Enter one label of up to 500 characters for each file'] });
    }
    const checked = await this.evidencePolicy.check(files);
    if (checked.errors.length > 0) throw validationFailed({ files: checked.errors });

    const stored: { storageKey: string }[] = [];
    try {
      const saved: {
        name: string;
        label: string | null;
        mediaType: string;
        size: number;
        sha256: string;
        storageKey: string;
      }[] = [];
      for (const [index, file] of checked.files.entries()) {
        const result = await this.store.save(file.bytes);
        stored.push(result);
        saved.push({
          name: file.originalName,
          label: (labels[index] ?? '').trim() || null,
          mediaType: file.kind.mediaType,
          size: file.bytes.length,
          ...result,
        });
      }
      await this.prisma.$transaction(async (tx) => {
        for (const file of saved) {
          const created = await tx.complaintAttachment.create({
            data: {
              complaintId: id,
              originalName: file.name,
              label: file.label,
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

  async saveRecommendation(
    id: string,
    recommendation: string,
    actor: StaffPrincipal,
    meta: RequestMeta,
  ): Promise<void> {
    const complaint = await this.prisma.complaint.findFirst({
      where: { id, assigneeId: actor.id },
      select: { id: true, decisionRecommendation: true },
    });
    if (!complaint) throw notFound();
    const value = recommendation.trim() || null;
    if (value === complaint.decisionRecommendation) return;
    await this.prisma.$transaction(async (tx) => {
      await tx.complaint.update({ where: { id }, data: { decisionRecommendation: value } });
      await this.audit.record(tx, {
        actorType: 'STAFF',
        actorId: actor.id,
        action: 'complaint.recommendation_updated',
        entityType: 'complaint',
        entityId: id,
        before: { hasRecommendation: Boolean(complaint.decisionRecommendation) },
        after: { hasRecommendation: Boolean(value) },
        meta,
      });
    });
  }

  /** The committee chairman's sign-off, changeable until the case is decided. */
  async giveOpinion(
    id: string,
    dto: GiveOpinionDto,
    actor: StaffPrincipal,
    meta: RequestMeta,
  ): Promise<void> {
    const complaint = await this.prisma.complaint.findFirst({
      where: { AND: [{ id }, caseScope(actor)] },
      select: {
        id: true,
        status: true,
        referenceNumber: true,
        assigneeId: true,
        _count: { select: { members: true } },
        members: { where: { staffId: actor.id } },
      },
    });
    if (!complaint) throw notFound();
    const member = complaint.members[0];
    const isChairman = complaint.assigneeId === actor.id && complaint._count.members > 0;
    if (!isChairman) {
      throw new ForbiddenException({
        code: 'FORBIDDEN',
        message: 'Only the committee chairman can submit investigation information on this case.',
      });
    }
    if (!OPINION_STATUSES.includes(complaint.status)) {
      throw new ConflictException({
        code: 'OPINION_CLOSED',
        message: 'Opinions can no longer be given: the case has been decided.',
      });
    }
    if (dto.opinion !== 'AGREE' && !dto.note) {
      throw validationFailed({ note: ['Give the reason'] });
    }
    await this.prisma.$transaction(async (tx) => {
      if (!member) {
        await tx.complaintMember.create({
          data: {
            complaintId: id,
            staffId: actor.id,
            addedById: actor.id,
            opinion: dto.opinion,
            opinionNote: dto.note ?? null,
            opinionAt: new Date(),
          },
        });
      } else {
        await tx.complaintMember.update({
          where: { complaintId_staffId: { complaintId: id, staffId: actor.id } },
          data: { opinion: dto.opinion, opinionNote: dto.note ?? null, opinionAt: new Date() },
        });
      }
      await this.audit.record(tx, {
        actorType: 'STAFF',
        actorId: actor.id,
        action: 'complaint.opinion_given',
        entityType: 'complaint',
        entityId: id,
        before: { opinion: member?.opinion ?? '' },
        after: { opinion: dto.opinion },
        meta,
      });
      await this.notifications.notify(
        tx,
        [complaint.assigneeId],
        'OPINION_GIVEN',
        complaint,
        actor.id,
      );
    });
  }

  /** An internal note (BR-08). The text stays on the case; the audit log records only that it was added. */
  async addNote(id: string, body: string, actor: StaffPrincipal, meta: RequestMeta): Promise<void> {
    if (!body) throw validationFailed({ body: ['Write the note'] });
    const complaint = await this.prisma.complaint.findFirst({
      where: { AND: [{ id }, caseScope(actor)] },
      select: {
        id: true,
        assigneeId: true,
        _count: { select: { members: true } },
        members: { where: { staffId: actor.id }, select: { staffId: true } },
      },
    });
    if (!complaint) throw notFound();
    const isCommitteeMember = complaint.members.length > 0;
    const isCommitteeChairman = complaint.assigneeId === actor.id && complaint._count.members > 0;
    if (
      (isCommitteeMember && !isCommitteeChairman) ||
      (!can(actor, 'ADD_NOTES') && !isCommitteeChairman)
    ) {
      throw new ForbiddenException({ code: 'FORBIDDEN', message: 'You cannot add notes.' });
    }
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

  /** Record the signed paper decision for an assigned case and close it atomically. */
  async recordDecisionResponse(
    dto: DecisionResponseDto,
    actor: StaffPrincipal,
    meta: RequestMeta,
  ): Promise<{ status: ComplaintStatus }> {
    const complaint = await this.prisma.complaint.findFirst({
      where: { id: dto.complaintId, assigneeId: actor.id },
      select: { id: true, status: true },
    });
    if (!complaint) throw notFound();
    if (complaint.status !== 'AWAITING_DECISION') {
      throw new ConflictException({
        code: 'CASE_STATUS_CHANGED',
        message: 'Only a case awaiting its final decision can be closed with a paper decision.',
      });
    }

    const now = new Date();
    const decisionDate = new Date(`${dto.decisionDate}T00:00:00.000Z`);
    await this.prisma.$transaction(async (tx) => {
      const moved = await tx.complaint.updateMany({
        where: { id: complaint.id, assigneeId: actor.id, status: 'AWAITING_DECISION' },
        data: {
          status: 'CLOSED',
          statusChangedAt: now,
          resolvedAt: decisionDate,
          closedAt: now,
        },
      });
      if (moved.count === 0) {
        throw new ConflictException({
          code: 'CASE_STATUS_CHANGED',
          message: 'The case has moved on. Reload it and try again.',
        });
      }
      const response = await tx.complaintDecisionResponse.create({
        data: {
          complaintId: complaint.id,
          decisionTaken: dto.decisionTaken,
          decisionDate,
          remark: dto.remark ?? null,
          recordedById: actor.id,
        },
      });
      await this.audit.record(tx, {
        actorType: 'STAFF',
        actorId: actor.id,
        action: 'complaint.decision_response_recorded',
        entityType: 'complaint',
        entityId: complaint.id,
        before: { status: complaint.status },
        after: {
          step: 'record_hardcopy_decision',
          status: 'CLOSED',
          decisionResponseId: response.id,
          decisionDate: dto.decisionDate,
        },
        meta,
      });
    });
    this.complainantUpdates.changed(complaint.id, 'close');
    return { status: 'CLOSED' };
  }

  /** The roles that may sit on a committee: those with JOIN_COMMITTEE (Settings > Roles). */
  private committeeRoles() {
    return this.permissions.rolesWith('JOIN_COMMITTEE');
  }

  /** Who can sit on a case committee: active staff whose role has JOIN_COMMITTEE. */
  async committeeCandidates(): Promise<CommitteeCandidate[]> {
    const users = await this.prisma.staffUser.findMany({
      where: { isActive: true, role: { in: await this.committeeRoles() } },
      select: { id: true, fullName: true, role: true, jobTitle: true },
      orderBy: [{ fullName: 'asc' }, { id: 'asc' }],
    });
    return users.map((staff) => committeeView({ staff }));
  }

  /** Who a case can be assigned to: every active case officer. */
  async assignees(): Promise<StaffPersonRef[]> {
    const users = await this.prisma.staffUser.findMany({
      where: { isActive: true, role: 'CASE_OFFICER' },
      select: { id: true, fullName: true },
      orderBy: [{ fullName: 'asc' }, { id: 'asc' }],
    });
    return users.map(personRef);
  }
}

/** The assigned investigator or a team lead may add files while the case is open. */
function canAddFiles(
  actor: StaffPrincipal,
  complaint: { status: ComplaintStatus; assigneeId: string | null },
  isCommitteeMember: boolean,
): boolean {
  if (isCommitteeMember && complaint.assigneeId !== actor.id) return false;
  if (complaint.status === 'SUBMITTED' || FINISHED_STATUSES.includes(complaint.status)) {
    return false;
  }
  return complaint.assigneeId === actor.id || CASE_MANAGERS.includes(actor.role);
}

function isCaseAction(value: string | null): value is CaseAction {
  return value !== null && (CASE_ACTIONS as readonly string[]).includes(value);
}
