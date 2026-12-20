import type { ReadStream } from 'node:fs';
import { BadRequestException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import type { Prisma } from '../../generated/prisma/index.js';
import { AuditService } from '../audit/audit.service.js';
import { actorNames } from '../audit/audit-query.service.js';
import type { StaffPrincipal } from '../auth/auth.decorators.js';
import { pageWindow } from '../common/paging.js';
import type { RequestMeta } from '../common/request-meta.js';
import { PrismaService } from '../prisma/prisma.service.js';
import type { ListComplaintsDto } from './dto/list-complaints.dto.js';
import type { AddInternalNoteDto } from './dto/add-internal-note.dto.js';
import type { AssignComplaintDto } from './dto/assign-complaint.dto.js';
import type { CreateComplaintCommitteeDto } from './dto/create-complaint-committee.dto.js';
import type { ReferComplaintDto } from './dto/refer-complaint.dto.js';
import type { CommitteeDecisionDto } from './dto/committee-decision.dto.js';
import type { UploadedEvidence } from './complaints.service.js';
import type {
  Page,
  StaffComplaintDetail,
  StaffComplaintListItem,
  StaffWorkUnitRef,
} from './dto/staff-complaint-views.js';
import { EvidenceStore } from './evidence-store.js';
import { cleanFileName, detectEvidenceKind } from './evidence-files.js';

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

function listItem(complaint: ListRow, lastActorName: string | null = null): StaffComplaintListItem {
  return {
    id: complaint.id,
    referenceNumber: complaint.referenceNumber,
    summary: summarize(complaint.description),
    status: complaint.status,
    lastActorName,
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

  async list(query: ListComplaintsDto, actor: StaffPrincipal): Promise<Page<StaffComplaintListItem>> {
    const where: Prisma.ComplaintWhereInput = {};
    const and: Prisma.ComplaintWhereInput[] = [];
    if (actor.role !== 'ADMIN' && actor.role !== 'OFFICER') {
      and.push({ OR: [
        { assigneeId: actor.id },
        { committee: { members: { some: { staffId: actor.id } } } },
        { committee: { chairId: actor.id } },
      ] });
    }
    if (query.status) where.status = query.status;
    if (query.channel) where.channel = query.channel;
    if (query.workUnitId) where.workUnitId = query.workUnitId;
    if (query.tipTypeId) where.tipTypes = { some: { categoryId: query.tipTypeId } };
    if (query.q) {
      const text = { contains: query.q, mode: 'insensitive' as const };
      and.push({ OR: [{ referenceNumber: text }, { description: text }, { suspectNames: text }] });
    }
    if (and.length > 0) where.AND = and;

    const [total, rows] = await this.prisma.$transaction([
      this.prisma.complaint.count({ where }),
      this.prisma.complaint.findMany({
        where,
        include: listInclude,
        orderBy: [{ receivedAt: 'desc' }, { id: 'desc' }],
        ...pageWindow(query),
      }),
    ]);
    const latestActions = await this.prisma.auditLog.findMany({
      where: {
        entityType: 'complaint',
        entityId: { in: rows.map((row) => row.id) },
      },
      distinct: ['entityId'],
      orderBy: [{ entityId: 'asc' }, { occurredAt: 'desc' }, { id: 'desc' }],
      select: { entityId: true, actorId: true },
    });
    const names = await actorNames(this.prisma, latestActions);
    const lastActorNames = new Map(
      latestActions.map((entry) => [entry.entityId, entry.actorId ? (names.get(entry.actorId) ?? null) : null]),
    );

    return {
      items: rows.map((row) => listItem(row, lastActorNames.get(row.id) ?? null)),
      total,
      page: query.page,
      pageSize: query.pageSize,
    };
  }

  private async assertComplaintAccess(complaintId: string, actor: StaffPrincipal) {
    if (actor.role === 'ADMIN' || actor.role === 'OFFICER') return;

    const complaint = await this.prisma.complaint.findUnique({
      where: { id: complaintId },
      select: {
        id: true,
        assigneeId: true,
        committee: {
          select: {
            chairId: true,
            members: { where: { staffId: actor.id }, select: { staffId: true } },
          },
        },
      },
    });
    if (!complaint) throw notFound();
    if (complaint.assigneeId === actor.id) return;
    if (complaint.committee?.chairId === actor.id) return;
    if (complaint.committee?.members.length) return;

    throw new ForbiddenException({
      code: 'COMPLAINT_ACCESS_DENIED',
      message: 'You can only access complaints assigned or referred to you.',
    });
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
    await this.assertComplaintAccess(id, actor);

    const complaint = await this.prisma.complaint.findUnique({
      where: { id },
      include: {
        ...listInclude,
        suspectWorkUnit: true,
        attachments: { orderBy: { createdAt: 'asc' } },
        assignee: { select: { id: true, fullName: true, role: true } },
        committee: {
          include: {
            chair: { select: { id: true, fullName: true, role: true } },
            members: { include: { staff: { select: { id: true, fullName: true, role: true } } } },
          },
        },
        investigatorAttachments: {
          include: { uploadedBy: { select: { id: true, fullName: true, role: true } } },
          orderBy: { createdAt: 'asc' },
        },
        internalNotes: {
          include: { author: { select: { id: true, fullName: true, role: true } } },
          orderBy: { createdAt: 'asc' },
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
        action: {
          notIn: [
            'complaint.viewed',
            'complaint.attachment_downloaded',
          ],
        },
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
      committee: complaint.committee
        ? {
            id: complaint.committee.id,
            name: complaint.committee.name,
            chair: { id: complaint.committee.chair.id, name: complaint.committee.chair.fullName, role: complaint.committee.chair.role },
            members: complaint.committee.members.map((member) => ({ id: member.staff.id, name: member.staff.fullName, role: member.staff.role })),
            decision: complaint.committee.decision,
            decisionOutcome: complaint.committee.decisionOutcome,
            decisionAt: complaint.committee.decisionAt?.toISOString() ?? null,
            createdAt: complaint.committee.createdAt.toISOString(),
          }
        : null,
      assignee: complaint.assignee
        ? { id: complaint.assignee.id, name: complaint.assignee.fullName, role: complaint.assignee.role }
        : null,
      investigatorAttachments: complaint.investigatorAttachments.map((entry) => ({
        id: entry.id,
        name: entry.originalName,
        mediaType: entry.mediaType,
        sizeBytes: entry.sizeBytes,
        sha256: entry.sha256,
        createdAt: entry.createdAt.toISOString(),
        uploadedBy: { id: entry.uploadedBy.id, name: entry.uploadedBy.fullName, role: entry.uploadedBy.role },
      })),
      internalNotes: complaint.internalNotes.map((entry) => ({
        id: entry.id,
        note: entry.note,
        createdAt: entry.createdAt.toISOString(),
        author: { id: entry.author.id, name: entry.author.fullName, role: entry.author.role },
      })),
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

  async refer(
    complaintId: string,
    dto: ReferComplaintDto,
    actor: StaffPrincipal,
    meta: RequestMeta,
  ) {
    const complaint = await this.prisma.complaint.findUnique({
      where: { id: complaintId },
      select: { id: true, status: true },
    });
    if (!complaint) throw notFound();

    await this.prisma.$transaction(async (tx) => {
      await tx.complaint.update({
        where: { id: complaintId },
        data: { status: 'REFERRED', statusChangedAt: new Date() },
      });
      await this.audit.record(tx, {
        actorType: 'STAFF',
        actorId: actor.id,
        action: 'complaint.referred',
        entityType: 'complaint',
        entityId: complaintId,
        before: { status: complaint.status },
        after: { status: 'REFERRED', target: dto.target, note: dto.note ?? null },
        meta,
      });
    });
    return { status: 'REFERRED', target: dto.target };
  }

  async createCommittee(
    complaintId: string,
    dto: CreateComplaintCommitteeDto,
    actor: StaffPrincipal,
    meta: RequestMeta,
  ) {
    const complaint = await this.prisma.complaint.findUnique({
      where: { id: complaintId },
      select: { id: true, committee: { select: { id: true } } },
    });
    if (!complaint) throw notFound();
    if (complaint.committee) {
      throw new BadRequestException({ code: 'COMMITTEE_EXISTS', message: 'A committee is already formed for this complaint.' });
    }

    const memberIds = Array.from(new Set(dto.memberIds));
    if (!memberIds.includes(dto.chairId)) {
      throw new BadRequestException({ code: 'CHAIR_NOT_MEMBER', message: 'The chairman must be one of the committee members.' });
    }
    const members = await this.prisma.staffUser.findMany({
      where: { id: { in: memberIds }, isActive: true },
      select: { id: true, fullName: true, role: true },
    });
    if (members.length !== memberIds.length) {
      throw new BadRequestException({ code: 'INVALID_MEMBER', message: 'Every committee member must be an active staff user.' });
    }

    const created = await this.prisma.$transaction(async (tx) => {
      const committee = await tx.complaintCommittee.create({
        data: {
          complaintId,
          name: dto.name,
          chairId: dto.chairId,
          members: { create: memberIds.map((staffId) => ({ staffId })) },
        },
        include: {
          chair: { select: { id: true, fullName: true, role: true } },
          members: { include: { staff: { select: { id: true, fullName: true, role: true } } } },
        },
      });
      await tx.complaint.update({
        where: { id: complaintId },
        data: { status: 'UNDER_INVESTIGATION', statusChangedAt: new Date() },
      });
      await this.audit.record(tx, {
        actorType: 'STAFF',
        actorId: actor.id,
        action: 'complaint.committee_formed',
        entityType: 'complaint',
        entityId: complaintId,
        after: { committeeId: committee.id, name: committee.name, chairId: dto.chairId, memberIds },
        meta,
      });
      return committee;
    });

    return {
      id: created.id,
      name: created.name,
      chair: { id: created.chair.id, name: created.chair.fullName, role: created.chair.role },
      members: created.members.map((member) => ({ id: member.staff.id, name: member.staff.fullName, role: member.staff.role })),
      decision: null,
      decisionOutcome: null,
      decisionAt: null,
      createdAt: created.createdAt.toISOString(),
    };
  }

  async committeeDecision(
    complaintId: string,
    dto: CommitteeDecisionDto,
    actor: StaffPrincipal,
    meta: RequestMeta,
  ) {
    const committee = await this.prisma.complaintCommittee.findUnique({
      where: { complaintId },
      include: { members: { select: { staffId: true } } },
    });
    if (!committee) throw notFound();
    if (committee.chairId !== actor.id) {
      throw new ForbiddenException({ code: 'COMMITTEE_CHAIR_REQUIRED', message: 'Only the committee chair can record the committee decision.' });
    }

    const updated = await this.prisma.$transaction(async (tx) => {
      const result = await tx.complaintCommittee.update({
        where: { id: committee.id },
        data: { decision: dto.decision, decisionOutcome: dto.outcome, decisionAt: new Date() },
      });
      await tx.complaint.update({
        where: { id: complaintId },
        data: {
          status: dto.outcome === 'RESOLVED'
            ? 'RESOLVED'
            : dto.outcome === 'DISMISSED'
              ? 'REJECTED'
              : dto.outcome === 'ESCALATED'
                ? 'ESCALATED'
                : 'UNDER_INVESTIGATION',
          statusChangedAt: new Date(),
        },
      });
      await this.audit.record(tx, {
        actorType: 'STAFF',
        actorId: actor.id,
        action: 'complaint.committee_decision',
        entityType: 'complaint',
        entityId: complaintId,
        after: { committeeId: committee.id, outcome: dto.outcome },
        meta,
      });
      return result;
    });
    return { outcome: updated.decisionOutcome, decision: updated.decision, decisionAt: updated.decisionAt?.toISOString() ?? null };
  }

  async assignableUsers() {
    const users = await this.prisma.staffUser.findMany({
      where: { isActive: true },
      orderBy: [{ fullName: 'asc' }],
      select: { id: true, fullName: true, role: true },
    });
    return users.map((user) => ({ id: user.id, name: user.fullName, role: user.role }));
  }

  async assign(
    complaintId: string,
    dto: AssignComplaintDto,
    actor: StaffPrincipal,
    meta: RequestMeta,
  ) {
    const [complaint, assignee] = await this.prisma.$transaction([
      this.prisma.complaint.findUnique({
        where: { id: complaintId },
        select: { id: true, assigneeId: true, status: true },
      }),
      this.prisma.staffUser.findFirst({
        where: { id: dto.assigneeId, isActive: true },
        select: { id: true, fullName: true, role: true },
      }),
    ]);
    if (!complaint) throw notFound();
    if (!assignee) {
      throw new NotFoundException({ code: 'ASSIGNEE_NOT_FOUND', message: 'Active assignee not found.' });
    }

    await this.prisma.$transaction(async (tx) => {
      await tx.complaint.update({
        where: { id: complaintId },
        data: { assigneeId: assignee.id, status: 'ASSIGNED', statusChangedAt: new Date() },
      });
      await this.audit.record(tx, {
        actorType: 'STAFF',
        actorId: actor.id,
        action: 'complaint.assigned',
        entityType: 'complaint',
        entityId: complaintId,
        before: { assigneeId: complaint.assigneeId, status: complaint.status },
        after: { assigneeId: assignee.id, assigneeName: assignee.fullName, assigneeRole: assignee.role, status: 'ASSIGNED' },
        meta,
      });
    });

    return { id: assignee.id, name: assignee.fullName, role: assignee.role };
  }

  private async assertCommitteeChair(complaintId: string, actor: StaffPrincipal) {
    if (actor.role !== 'COMMITTEE') return;
    const membership = await this.prisma.complaintCommitteeMember.findFirst({
      where: { staffId: actor.id, committee: { complaintId } },
      include: { committee: { select: { chairId: true } } },
    });
    if (!membership || membership.committee.chairId !== actor.id) {
      throw new ForbiddenException({
        code: 'COMMITTEE_CHAIR_REQUIRED',
        message: 'Only the elected committee chair can act for this committee.',
      });
    }
  }

  async addInvestigatorAttachments(
    complaintId: string,
    files: UploadedEvidence[],
    actor: StaffPrincipal,
    meta: RequestMeta,
  ) {
    await this.assertComplaintAccess(complaintId, actor);
    await this.assertCommitteeChair(complaintId, actor);
    const complaint = await this.prisma.complaint.findUnique({
      where: { id: complaintId },
      select: { id: true },
    });
    if (!complaint) throw notFound();
    if (files.length === 0) {
      throw new BadRequestException({ code: 'NO_ATTACHMENTS', message: 'Choose at least one file.' });
    }

    const stored: Array<{ originalName: string; mediaType: string; sizeBytes: number; sha256: string; storageKey: string }> = [];
    let createdAttachments: Array<{ id: string; originalName: string; mediaType: string; sizeBytes: number; sha256: string; createdAt: Date }> = [];
    try {
      for (const file of files) {
        const originalName = cleanFileName(file.originalname);
        const kind = file.size > 0 ? detectEvidenceKind(file.buffer, originalName) : null;
        if (!kind) {
          throw new BadRequestException({ code: 'INVALID_ATTACHMENT', message: `${originalName} is not a PDF, JPG, PNG or Word (.docx) file.` });
        }
        const saved = await this.store.save(file.buffer);
        stored.push({ originalName, mediaType: kind.mediaType, sizeBytes: file.size, sha256: saved.sha256, storageKey: saved.storageKey });
      }

      await this.prisma.$transaction(async (tx) => {
        createdAttachments = [];
        if (actor.role === 'LAWYER' || actor.role === 'AUDITOR' || actor.role === 'COMMITTEE') {
          await tx.complaint.update({
            where: { id: complaintId },
            data: { status: 'UNDER_INVESTIGATION', statusChangedAt: new Date() },
          });
        }
        for (const file of stored) {
          const created = await tx.complaintInvestigatorAttachment.create({
            data: { complaintId, uploadedById: actor.id, ...file },
          });
          createdAttachments.push(created);
          await this.audit.record(tx, {
            actorType: 'STAFF',
            actorId: actor.id,
            action: 'complaint.investigator_attachment_added',
            entityType: 'complaint',
            entityId: complaintId,
            after: { attachmentId: created.id, name: file.originalName, sha256: file.sha256, bytes: file.sizeBytes },
            meta,
          });
        }
      });
    } catch (error) {
      await Promise.all(stored.map((file) => this.store.remove(file.storageKey).catch(() => undefined)));
      throw error;
    }

    return createdAttachments.map((file) => ({
      id: file.id,
      name: file.originalName,
      mediaType: file.mediaType,
      sizeBytes: file.sizeBytes,
      sha256: file.sha256,
      createdAt: file.createdAt.toISOString(),
      uploadedBy: { id: actor.id, name: actor.fullName, role: actor.role },
    }));
  }

  async investigatorAttachment(
    complaintId: string,
    attachmentId: string,
    actor: StaffPrincipal,
    meta: RequestMeta,
  ) {
    await this.assertComplaintAccess(complaintId, actor);
    const file = await this.prisma.complaintInvestigatorAttachment.findFirst({
      where: { id: attachmentId, complaintId },
    });
    if (!file) throw new NotFoundException({ code: 'ATTACHMENT_NOT_FOUND', message: 'Attachment not found.' });

    const stream = this.store.open(file.storageKey);
    await new Promise<void>((resolve, reject) => {
      stream.once('open', () => resolve());
      stream.once('error', reject);
    }).catch(() => {
      throw new NotFoundException({ code: 'ATTACHMENT_NOT_FOUND', message: 'Attachment not found.' });
    });

    await this.audit.record(this.prisma, {
      actorType: 'STAFF',
      actorId: actor.id,
      action: 'complaint.investigator_attachment_downloaded',
      entityType: 'complaint',
      entityId: complaintId,
      after: { attachmentId: file.id, sha256: file.sha256 },
      meta,
    }).catch((error) => {
      stream.destroy();
      throw error;
    });

    return { name: file.originalName, mediaType: file.mediaType, sizeBytes: file.sizeBytes, stream };
  }

  async addInternalNote(
    complaintId: string,
    dto: AddInternalNoteDto,
    actor: StaffPrincipal,
    meta: RequestMeta,
  ) {
    await this.assertComplaintAccess(complaintId, actor);
    await this.assertCommitteeChair(complaintId, actor);
    const complaint = await this.prisma.complaint.findUnique({
      where: { id: complaintId },
      select: { id: true },
    });
    if (!complaint) throw notFound();

    const entry = await this.prisma.$transaction(async (tx) => {
      if (actor.role === 'LAWYER' || actor.role === 'AUDITOR' || actor.role === 'COMMITTEE') {
        await tx.complaint.update({
          where: { id: complaintId },
          data: { status: 'UNDER_REVIEW', statusChangedAt: new Date() },
        });
      }
      const created = await tx.complaintInternalNote.create({
        data: { complaintId, authorId: actor.id, note: dto.note },
        include: { author: { select: { id: true, fullName: true, role: true } } },
      });
      await this.audit.record(tx, {
        actorType: 'STAFF',
        actorId: actor.id,
        action: 'complaint.internal_note_added',
        entityType: 'complaint',
        entityId: complaintId,
        after: { noteId: created.id, note: created.note },
        meta,
      });
      return created;
    });

    return {
      id: entry.id,
      note: entry.note,
      createdAt: entry.createdAt.toISOString(),
      author: { id: entry.author.id, name: entry.author.fullName, role: entry.author.role },
    };
  }

  /** An evidence file, for download. Every download is audited, like opening the case. */
  async attachment(
    complaintId: string,
    attachmentId: string,
    actor: StaffPrincipal,
    meta: RequestMeta,
  ): Promise<{ name: string; mediaType: string; sizeBytes: number; stream: ReadStream }> {
    await this.assertComplaintAccess(complaintId, actor);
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
