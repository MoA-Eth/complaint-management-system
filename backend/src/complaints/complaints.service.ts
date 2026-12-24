import {
  ConflictException,
  HttpException,
  HttpStatus,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import type { ComplaintStatus, ReportKind } from '../../generated/prisma/index.js';
import { AuditService } from '../audit/audit.service.js';
import { addisDate } from '../common/addis-time.js';
import { CategoriesService, localizedName } from '../categories/categories.service.js';
import type { RequestMeta } from '../common/request-meta.js';
import { validationFailed, type FieldErrors } from '../common/validation.js';
import { NotificationsService } from '../notifications/notifications.service.js';
import { NotificationEmailer } from '../notifications/notification-emailer.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { ServiceLevelsService } from '../service-levels/service-levels.service.js';
import { WorkUnitsService } from '../work-units/work-units.service.js';
import type { PublicComplaintStatus, SubmittedComplaint } from './dto/complaint-views.js';
import type { SubmitComplaintDto } from './dto/submit-complaint.dto.js';
import type { AppealDto } from './dto/appeal.dto.js';
import type { GiveFeedbackDto } from './dto/feedback.dto.js';
import type { ReplyComplaintDto } from './dto/reply-complaint.dto.js';
import type { TrackComplaintDto } from './dto/track-complaint.dto.js';
import type { EvidenceKind } from './evidence-files.js';
import { appealDeadline, canAppeal } from './appeal.js';
import { EvidencePolicy } from './evidence-policy.js';
import { EvidenceStore, type StoredFile } from './evidence-store.js';
import { formatReferenceNumber, referenceScope } from './reference-number.js';
import {
  DUMMY_TRACKING_HASH,
  generateTrackingCode,
  hashTrackingCode,
  trackingLookup,
  verifyTrackingCode,
} from './tracking-code.js';

/** A file as received from the browser (the parts of a multer file this service uses). */
export interface UploadedEvidence {
  originalname: string;
  size: number;
  buffer: Buffer;
}

interface EvidenceFile {
  originalName: string;
  kind: EvidenceKind;
  bytes: Buffer;
}

/** Wrong tracking codes allowed per complaint before tracking it is paused. */
export const MAX_TRACKING_ATTEMPTS = 5;
export const TRACKING_LOCK_MINUTES = 15;

/** Reports checked for one code: codes share their first 4 characters with ~1 in 923,521 others. */
const MAX_LOOKUP_MATCHES = 10;

const NOT_FOUND_MESSAGE =
  'We could not find a complaint with that tracking code. Check it and try again.';

/** Finished with an outcome: the complainant can rate how it was handled (US-045). */
const FEEDBACK_STATUSES: ComplaintStatus[] = ['REFERRED', 'CLOSED'];

/** Statuses where the organization's response is shown to the complainant. */
const PUBLIC_RESPONSE_STATUSES: ComplaintStatus[] = ['REFERRED', 'CLOSED', 'REJECTED', 'REOPENED'];

@Injectable()
export class ComplaintsService {
  private readonly logger = new Logger(ComplaintsService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly categories: CategoriesService,
    private readonly audit: AuditService,
    private readonly workUnits: WorkUnitsService,
    private readonly store: EvidenceStore,
    private readonly notifications: NotificationsService,
    private readonly emailer: NotificationEmailer,
    private readonly evidencePolicy: EvidencePolicy,
    private readonly levels: ServiceLevelsService,
  ) {}

  /**
   * Registers a complaint from the web form with a new reference number and tracking code
   * (FR-001, FR-003), together with any evidence files.
   */
  async submitWeb(
    dto: SubmitComplaintDto,
    files: UploadedEvidence[],
    meta: RequestMeta,
  ): Promise<SubmittedComplaint> {
    // The public side takes tip-offs only; complaints filed earlier stay as they are.
    const kind: ReportKind = 'TIP';
    const { tipTypes, workUnit, evidence } = await this.checkAnswers(dto, kind, files);
    // A complaint is answered by phone, so it always has a name; a tip is anonymous unless the
    // reporter chooses otherwise.
    const isAnonymous = kind === 'COMPLAINT' ? false : (dto.isAnonymous ?? true);

    // BR-09: an anonymous report stores no identity, whatever the request contained.
    const identity = isAnonymous
      ? { complainantName: null, complainantPhone: null, complainantEmail: null }
      : {
          complainantName: dto.complainantName ?? null,
          complainantPhone: dto.complainantPhone ?? null,
          complainantEmail: dto.complainantEmail ?? null,
        };

    const trackingCode = generateTrackingCode();
    const trackingCodeHash = await hashTrackingCode(trackingCode);
    const receivedAt = new Date();
    const scope = referenceScope(receivedAt);

    // Files are written first; if the report is not saved, they are removed again.
    const stored: (StoredFile & EvidenceFile)[] = [];
    try {
      for (const file of evidence) stored.push({ ...file, ...(await this.store.save(file.bytes)) });
    } catch (error) {
      await this.removeFiles(stored);
      throw error;
    }

    let complaint: { id: string; referenceNumber: string; receivedAt: Date };
    try {
      complaint = await this.prisma.$transaction(async (tx) => {
        // Row-locked increment: concurrent submissions queue here and each gets the next number.
        // It rolls back with the transaction, so failed submissions do not leave gaps.
        const [{ last_value: sequence }] = await tx.$queryRaw<[{ last_value: number }]>`
          INSERT INTO "reference_counter" ("scope", "last_value", "updated_at")
          VALUES (${scope}, 1, now())
          ON CONFLICT ("scope") DO UPDATE
            SET "last_value" = "reference_counter"."last_value" + 1, "updated_at" = now()
          RETURNING "last_value"`;

        const created = await tx.complaint.create({
          data: {
            referenceNumber: formatReferenceNumber(scope, sequence),
            channel: 'WEB',
            kind,
            status: 'SUBMITTED',
            receivedAt,
            statusChangedAt: receivedAt,
            tipTypes: { create: tipTypes.map((tipType) => ({ categoryId: tipType.id })) },
            otherTipType: dto.otherTipType ?? null,
            workUnitId: workUnit?.id ?? null,
            occurredOn: dto.occurredOn ? new Date(`${dto.occurredOn}T00:00:00Z`) : null,
            incidentStatus: dto.incidentStatus ?? null,
            description: dto.description,
            suspectNames: dto.suspectNames ?? null,
            suspectWorkUnitId: dto.suspectWorkUnitId ?? null,
            estimatedLossBirr: dto.estimatedLossBirr ?? null,
            harmToInstitution: dto.harmToInstitution ?? false,
            harmToPeople: dto.harmToPeople ?? false,
            otherHarm: dto.otherHarm ?? null,
            // Questions left out stay unanswered (null) rather than taken as "no".
            evidence: dto.evidence ?? null,
            evidenceNote: dto.evidence === 'NO_EVIDENCE' ? null : (dto.evidenceNote ?? null),
            hasWitnesses: dto.hasWitnesses ?? null,
            reportedElsewhere: dto.reportedElsewhere ?? null,
            reportedElsewhereTo: dto.reportedElsewhere ? (dto.reportedElsewhereTo ?? null) : null,
            hasConflictOfInterest: dto.hasConflictOfInterest ?? null,
            isAnonymous,
            ...identity,
            declaredTruthful: true,
            preferredLanguage: dto.preferredLanguage ?? 'en',
            trackingCodeHash,
            trackingLookup: trackingLookup(trackingCode),
            attachments: {
              create: stored.map((file) => ({
                originalName: file.originalName,
                mediaType: file.kind.mediaType,
                sizeBytes: file.bytes.length,
                sha256: file.sha256,
                storageKey: file.storageKey,
              })),
            },
          },
          select: { id: true, referenceNumber: true, receivedAt: true },
        });

        await this.audit.record(tx, {
          actorType: 'PUBLIC',
          action: 'complaint.submitted',
          entityType: 'complaint',
          entityId: created.id,
          // No personal data or free text in the audit trail; those stay on the report.
          after: {
            referenceNumber: created.referenceNumber,
            channel: 'WEB',
            kind,
            status: 'SUBMITTED',
            tipTypes: tipTypes.map((tipType) => tipType.code),
            otherTipType: dto.otherTipType !== undefined,
            workUnit: workUnit?.code ?? null,
            sensitive: tipTypes.some((tipType) => tipType.isSensitive),
            isAnonymous,
            evidence: dto.evidence ?? null,
            attachments: stored.map((file) => ({ sha256: file.sha256, bytes: file.bytes.length })),
          },
          meta,
        });
        await this.notifications.notify(
          tx,
          await this.notifications.submissionRecipients(tx),
          'NEW_COMPLAINT',
          created,
        );

        return created;
      });
    } catch (error) {
      await this.removeFiles(stored);
      throw error;
    }

    // In the background: a slow or refused email must never hold up the person reporting.
    void this.emailer.round();
    this.logger.log(
      { referenceNumber: complaint.referenceNumber, attachments: stored.length },
      'Web report submitted',
    );
    return {
      referenceNumber: complaint.referenceNumber,
      trackingCode,
      submittedAt: complaint.receivedAt.toISOString(),
    };
  }

  /**
   * Registers a report sent by SMS: only what happened, as written. A tip is anonymous and keeps
   * no phone number; a complaint keeps the sender's number so staff can call back. Staff fill in
   * the type and department when they register it.
   */
  async submitSms(input: {
    kind: ReportKind;
    description: string;
    phone: string | null;
    language: 'en' | 'am';
  }): Promise<SubmittedComplaint & { id: string }> {
    const isAnonymous = input.kind === 'TIP';
    const trackingCode = generateTrackingCode();
    const trackingCodeHash = await hashTrackingCode(trackingCode);
    const receivedAt = new Date();
    const scope = referenceScope(receivedAt);

    const complaint = await this.prisma.$transaction(async (tx) => {
      const [{ last_value: sequence }] = await tx.$queryRaw<[{ last_value: number }]>`
        INSERT INTO "reference_counter" ("scope", "last_value", "updated_at")
        VALUES (${scope}, 1, now())
        ON CONFLICT ("scope") DO UPDATE
          SET "last_value" = "reference_counter"."last_value" + 1, "updated_at" = now()
        RETURNING "last_value"`;

      const created = await tx.complaint.create({
        data: {
          referenceNumber: formatReferenceNumber(scope, sequence),
          channel: 'SMS',
          kind: input.kind,
          status: 'SUBMITTED',
          receivedAt,
          statusChangedAt: receivedAt,
          description: input.description,
          isAnonymous,
          complainantName: null,
          complainantPhone: isAnonymous ? null : input.phone,
          complainantEmail: null,
          // They chose to text in, so they are answered by SMS.
          preferredContact: isAnonymous ? 'NONE' : 'SMS',
          smsConsent: !isAnonymous,
          declaredTruthful: false,
          preferredLanguage: input.language,
          trackingCodeHash,
          trackingLookup: trackingLookup(trackingCode),
        },
        select: { id: true, referenceNumber: true, receivedAt: true },
      });

      await this.audit.record(tx, {
        actorType: 'PUBLIC',
        action: 'complaint.submitted',
        entityType: 'complaint',
        entityId: created.id,
        after: {
          referenceNumber: created.referenceNumber,
          channel: 'SMS',
          kind: input.kind,
          status: 'SUBMITTED',
          isAnonymous,
        },
        meta: { ipAddress: null, userAgent: 'sms', requestId: null },
      });
      await this.notifications.notify(
        tx,
        await this.notifications.submissionRecipients(tx),
        'NEW_COMPLAINT',
        created,
      );
      return created;
    });

    // In the background: a slow or refused email must never hold up the person reporting.
    void this.emailer.round();
    this.logger.log({ referenceNumber: complaint.referenceNumber }, 'SMS report submitted');
    return {
      id: complaint.id,
      referenceNumber: complaint.referenceNumber,
      trackingCode,
      submittedAt: complaint.receivedAt.toISOString(),
    };
  }

  /**
   * Checks what the field rules cannot: what each kind of report needs, list entries, the date,
   * and the files' real types.
   */
  private async checkAnswers(dto: SubmitComplaintDto, kind: ReportKind, files: UploadedEvidence[]) {
    const errors: FieldErrors = {};
    const complaint = kind === 'COMPLAINT';

    const tipTypes = await this.categories.findFilingCategories(dto.tipTypeIds ?? [], kind);
    if (!tipTypes) {
      errors.tipTypeIds = [
        complaint
          ? 'Choose what your complaint is about from the list'
          : 'Choose what kind of wrongdoing this is from the list',
      ];
    } else if (complaint && tipTypes.length === 0 && !dto.otherTipType) {
      errors.tipTypeIds = ['Choose what your complaint is about, or describe it under Other'];
    }

    const workUnit = dto.workUnitId ? await this.workUnits.findActive(dto.workUnitId) : null;
    if (dto.workUnitId && !workUnit) {
      errors.workUnitId = ['Choose where it happened from the list'];
    } else if (complaint && !dto.workUnitId) {
      errors.workUnitId = ['Choose which department your complaint is about'];
    }
    if (dto.suspectWorkUnitId && !(await this.workUnits.findActive(dto.suspectWorkUnitId))) {
      errors.suspectWorkUnitId = ['Choose their department from the list'];
    }

    if (dto.occurredOn && dto.occurredOn > addisDate(new Date())) {
      errors.occurredOn = ['The date it happened cannot be in the future'];
    }

    const evidence: EvidenceFile[] = [];
    if (files.length > 0 && dto.evidence !== 'HAS_EVIDENCE') {
      errors.files = ['Attach files only if you answered that you have evidence'];
    }
    if (files.length > 0 && !errors.files) {
      const checked = await this.evidencePolicy.check(files);
      if (checked.errors.length > 0) errors.files = checked.errors;
      evidence.push(...checked.files);
    }

    if (Object.keys(errors).length > 0 || !tipTypes) throw validationFailed(errors);
    return { tipTypes, workUnit, evidence };
  }

  private async removeFiles(files: StoredFile[]): Promise<void> {
    await Promise.all(
      files.map((file) =>
        this.store.remove(file.storageKey).catch((error: unknown) => {
          this.logger.error({ err: error, storageKey: file.storageKey }, 'Could not remove file');
        }),
      ),
    );
  }

  /** The complainant's view of a complaint, given its tracking code. */
  async track(dto: TrackComplaintDto, meta: RequestMeta): Promise<PublicComplaintStatus> {
    const complaint = await this.verified(dto, meta);
    const feedback = await this.currentFeedback(complaint);
    return {
      referenceNumber: complaint.referenceNumber,
      status: complaint.status,
      submittedAt: complaint.receivedAt.toISOString(),
      lastUpdatedAt: complaint.statusChangedAt.toISOString(),
      tipTypes: complaint.tipTypes.map(({ category }) => localizedName(category)),
      otherTipType: complaint.otherTipType,
      workUnit: complaint.workUnit ? localizedName(complaint.workUnit) : null,
      // Shown once the case is decided; internal notes and findings never are.
      response: PUBLIC_RESPONSE_STATUSES.includes(complaint.status)
        ? complaint.publicResponse
        : null,
      infoRequest: complaint.status === 'UNDER_INVESTIGATION' ? complaint.infoRequest : null,
      canGiveFeedback: FEEDBACK_STATUSES.includes(complaint.status) && !feedback,
      feedback: feedback && {
        rating: feedback.rating,
        comment: feedback.comment,
        givenAt: feedback.createdAt.toISOString(),
      },
      canAppeal: canAppeal(complaint),
      appealBy: canAppeal(complaint) ? (appealDeadline(complaint)?.toISOString() ?? null) : null,
      appeal: complaint.appealedAt && {
        appealedAt: complaint.appealedAt.toISOString(),
        // The answer is shown once the original outcome is kept; a reopened case speaks for itself.
        response: complaint.appealResponse,
      },
    };
  }

  /**
   * The complainant disagrees with the outcome and asks for it to be looked at again: once per
   * case, within the appeal window. The case gets a new target date and the team leads are told.
   */
  async appeal(dto: AppealDto, meta: RequestMeta): Promise<PublicComplaintStatus> {
    const complaint = await this.verified(dto, meta);
    if (!canAppeal(complaint)) {
      throw new ConflictException({
        code: 'APPEAL_NOT_OPEN',
        message: complaint.appealedAt
          ? 'This outcome has already been appealed.'
          : 'This outcome can no longer be appealed.',
      });
    }
    const now = new Date();
    const dueAt = await this.levels.dueDate(this.prisma, complaint.priority ?? 'MEDIUM', now);
    await this.prisma.$transaction(async (tx) => {
      const moved = await tx.complaint.updateMany({
        where: { id: complaint.id, status: complaint.status, appealedAt: null },
        data: {
          statusChangedAt: now,
          appealedAt: now,
          appealReason: dto.reason,
          appealResponse: null,
          dueAt,
          slaPausedAt: null,
          slaWarnedAt: null,
          escalatedAt: null,
        },
      });
      if (moved.count === 0) {
        throw new ConflictException({
          code: 'APPEAL_NOT_OPEN',
          message: 'This outcome can no longer be appealed.',
        });
      }
      // The reason is free text and stays out of the audit log, like a reply.
      await this.audit.record(tx, {
        actorType: 'PUBLIC',
        action: 'complaint.appealed',
        entityType: 'complaint',
        entityId: complaint.id,
        before: { status: complaint.status },
        after: { status: complaint.status, dueAt: dueAt.toISOString() },
        meta,
      });
      await this.notifications.notify(
        tx,
        await this.notifications.caseManagers(tx),
        'APPEAL_RECEIVED',
        complaint,
      );
    });
    return this.track(dto, meta);
  }

  /** The rating given since the case was last resolved; an earlier one belongs to an earlier outcome. */
  private currentFeedback(complaint: {
    id: string;
    status: ComplaintStatus;
    resolvedAt: Date | null;
  }) {
    if (!FEEDBACK_STATUSES.includes(complaint.status)) return Promise.resolve(null);
    return this.prisma.complaintFeedback.findFirst({
      where: {
        complaintId: complaint.id,
        ...(complaint.resolvedAt ? { createdAt: { gte: complaint.resolvedAt } } : {}),
      },
      orderBy: { createdAt: 'desc' },
    });
  }

  /** The complainant rates how their complaint was handled, once per resolution (US-045). */
  async giveFeedback(dto: GiveFeedbackDto, meta: RequestMeta): Promise<PublicComplaintStatus> {
    const complaint = await this.verified(dto, meta);
    if (!FEEDBACK_STATUSES.includes(complaint.status)) {
      throw new ConflictException({
        code: 'FEEDBACK_NOT_OPEN',
        message: 'You can rate your complaint once it has been resolved.',
      });
    }
    if (await this.currentFeedback(complaint)) {
      throw new ConflictException({
        code: 'FEEDBACK_ALREADY_GIVEN',
        message: 'You have already rated how this complaint was handled. Thank you.',
      });
    }
    await this.prisma.$transaction(async (tx) => {
      const feedback = await tx.complaintFeedback.create({
        data: { complaintId: complaint.id, rating: dto.rating, comment: dto.comment ?? null },
      });
      // The rating only: comments are free text and stay out of the audit log.
      await this.audit.record(tx, {
        actorType: 'PUBLIC',
        action: 'complaint.feedback_given',
        entityType: 'complaint',
        entityId: complaint.id,
        after: { feedbackId: feedback.id, rating: dto.rating, comment: Boolean(dto.comment) },
        meta,
      });
    });
    return this.track(dto, meta);
  }

  /**
   * The complainant answers a request for information from the tracking page, with files if they
   * have them. The investigation then carries on and the target date moves on by the pause.
   */
  async reply(
    dto: ReplyComplaintDto,
    files: UploadedEvidence[],
    meta: RequestMeta,
  ): Promise<PublicComplaintStatus> {
    const complaint = await this.verified(dto, meta);
    if (complaint.status !== 'UNDER_INVESTIGATION' || !complaint.infoRequest) {
      throw new ConflictException({
        code: 'NOT_AWAITING_INFORMATION',
        message: 'We are not waiting for information on this report.',
      });
    }
    const checked = await this.evidencePolicy.check(files);
    if (checked.errors.length > 0) throw validationFailed({ files: checked.errors });
    const evidence: { originalName: string; kind: EvidenceKind; bytes: Buffer }[] = checked.files;

    const stored: StoredFile[] = [];
    const now = new Date();
    try {
      for (const file of evidence) stored.push(await this.store.save(file.bytes));
      await this.prisma.$transaction(async (tx) => {
        const resumed = await tx.complaint.updateMany({
          where: {
            id: complaint.id,
            status: 'UNDER_INVESTIGATION',
            infoRequest: complaint.infoRequest,
          },
          data: {
            status: 'UNDER_INVESTIGATION',
            statusChangedAt: now,
            infoRequest: null,
            slaPausedAt: null,
            slaWarnedAt: null,
            escalatedAt: null,
            ...(complaint.dueAt && complaint.slaPausedAt
              ? {
                  dueAt: new Date(
                    complaint.dueAt.getTime() + (now.getTime() - complaint.slaPausedAt.getTime()),
                  ),
                }
              : {}),
          },
        });
        if (resumed.count === 0) {
          throw new ConflictException({
            code: 'NOT_AWAITING_INFORMATION',
            message: 'We are not waiting for information on this report.',
          });
        }
        const reply = await tx.complainantReply.create({
          data: {
            complaintId: complaint.id,
            question: complaint.infoRequest ?? '',
            body: dto.message,
          },
        });
        await tx.complaintAttachment.createMany({
          data: evidence.map((file, i) => ({
            complaintId: complaint.id,
            originalName: file.originalName,
            mediaType: file.kind.mediaType,
            sizeBytes: file.bytes.length,
            sha256: stored[i].sha256,
            storageKey: stored[i].storageKey,
          })),
        });
        await this.audit.record(tx, {
          actorType: 'PUBLIC',
          action: 'complaint.reply_received',
          entityType: 'complaint',
          entityId: complaint.id,
          before: { status: 'UNDER_INVESTIGATION' },
          after: { status: 'UNDER_INVESTIGATION', replyId: reply.id, files: evidence.length },
          meta,
        });
        const managers = complaint.assigneeId ? [] : await this.notifications.caseManagers(tx);
        await this.notifications.notify(
          tx,
          complaint.assigneeId ? [complaint.assigneeId] : managers,
          'INFO_RECEIVED',
          complaint,
        );
      });
    } catch (error) {
      await this.removeFiles(stored);
      throw error;
    }
    return this.track(dto, meta);
  }

  /**
   * The complaint for this tracking code. The code's first characters find the reports that could
   * match (rarely more than one); the code is then checked against each one's hash. A wrong code
   * counts towards a pause on every report it could have been for.
   */
  private async verified(dto: TrackComplaintDto, meta: RequestMeta) {
    const lookup = trackingLookup(dto.trackingCode);
    const candidates = lookup
      ? await this.prisma.complaint.findMany({
          where: { trackingLookup: lookup },
          include: {
            tipTypes: { include: { category: true }, orderBy: { category: { sortOrder: 'asc' } } },
            workUnit: true,
          },
          orderBy: { receivedAt: 'desc' },
          take: MAX_LOOKUP_MATCHES,
        })
      : [];

    if (candidates.length === 0) {
      await verifyTrackingCode(dto.trackingCode, DUMMY_TRACKING_HASH);
      throw new NotFoundException({ code: 'COMPLAINT_NOT_FOUND', message: NOT_FOUND_MESSAGE });
    }

    const now = new Date();
    const isLocked = (c: { trackingLockedUntil: Date | null }) =>
      c.trackingLockedUntil !== null && c.trackingLockedUntil > now;

    for (const complaint of candidates) {
      if (!(await verifyTrackingCode(dto.trackingCode, complaint.trackingCodeHash))) continue;
      if (complaint.trackingLockedUntil && isLocked(complaint)) {
        throw this.trackingLocked(complaint.trackingLockedUntil);
      }
      if (complaint.trackingFailedAttempts > 0) {
        await this.prisma.complaint.update({
          where: { id: complaint.id },
          data: { trackingFailedAttempts: 0, trackingLockedUntil: null },
        });
      }
      return complaint;
    }

    for (const complaint of candidates) {
      if (!isLocked(complaint)) {
        await this.recordFailedAttempt(complaint.id, complaint.referenceNumber, now, meta);
      }
    }
    throw new NotFoundException({ code: 'COMPLAINT_NOT_FOUND', message: NOT_FOUND_MESSAGE });
  }

  private async recordFailedAttempt(
    id: string,
    referenceNumber: string,
    now: Date,
    meta: RequestMeta,
  ): Promise<void> {
    await this.prisma.$transaction(async (tx) => {
      const { trackingFailedAttempts } = await tx.complaint.update({
        where: { id },
        data: { trackingFailedAttempts: { increment: 1 } },
        select: { trackingFailedAttempts: true },
      });
      if (trackingFailedAttempts < MAX_TRACKING_ATTEMPTS) return;

      const lockedUntil = new Date(now.getTime() + TRACKING_LOCK_MINUTES * 60_000);
      await tx.complaint.update({
        where: { id },
        data: { trackingFailedAttempts: 0, trackingLockedUntil: lockedUntil },
      });
      await this.audit.record(tx, {
        actorType: 'SYSTEM',
        action: 'complaint.tracking_locked',
        entityType: 'complaint',
        entityId: id,
        after: { referenceNumber, failedAttempts: trackingFailedAttempts, lockedUntil },
        meta,
      });
      this.logger.warn({ referenceNumber }, 'Tracking paused after repeated wrong tracking codes');
    });
  }

  private trackingLocked(until: Date): HttpException {
    return new HttpException(
      {
        statusCode: HttpStatus.TOO_MANY_REQUESTS,
        code: 'TRACKING_LOCKED',
        message: 'Too many wrong tracking codes for this complaint. Try again later.',
        retryAt: until.toISOString(),
      },
      HttpStatus.TOO_MANY_REQUESTS,
    );
  }
}
