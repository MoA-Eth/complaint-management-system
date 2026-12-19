import { HttpException, HttpStatus, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { AuditService } from '../audit/audit.service.js';
import { CategoriesService } from '../categories/categories.service.js';
import type { RequestMeta } from '../common/request-meta.js';
import { validationFailed } from '../common/validation.js';
import { PrismaService } from '../prisma/prisma.service.js';
import type { PublicComplaintStatus, SubmittedComplaint } from './dto/complaint-views.js';
import type { SubmitComplaintDto } from './dto/submit-complaint.dto.js';
import type { TrackComplaintDto } from './dto/track-complaint.dto.js';
import {
  formatReferenceNumber,
  normalizeReferenceNumber,
  referenceScope,
} from './reference-number.js';
import {
  DUMMY_TRACKING_HASH,
  generateTrackingCode,
  hashTrackingCode,
  verifyTrackingCode,
} from './tracking-code.js';

/** Wrong tracking codes allowed per complaint before tracking it is paused. */
export const MAX_TRACKING_ATTEMPTS = 5;
export const TRACKING_LOCK_MINUTES = 15;

const NOT_FOUND_MESSAGE =
  'We could not find a complaint with that reference number and tracking code. Check both and try again.';

@Injectable()
export class ComplaintsService {
  private readonly logger = new Logger(ComplaintsService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly categories: CategoriesService,
    private readonly audit: AuditService,
  ) {}

  /** Registers a web complaint with a new reference number and tracking code (FR-001, FR-003). */
  async submitWeb(dto: SubmitComplaintDto, meta: RequestMeta): Promise<SubmittedComplaint> {
    const category = await this.categories.findFilingCategory(dto.categoryId);
    if (!category) {
      throw validationFailed({
        categoryId: ['Choose what your complaint is about from the list'],
      });
    }

    // BR-09: an anonymous complaint stores no identity, whatever the request contained.
    const identity = dto.isAnonymous
      ? {
          complainantName: null,
          complainantPhone: null,
          complainantEmail: null,
          preferredContact: 'NONE' as const,
          smsConsent: false,
        }
      : {
          complainantName: dto.complainantName ?? null,
          complainantPhone: dto.complainantPhone ?? null,
          complainantEmail: dto.complainantEmail ?? null,
          preferredContact: dto.preferredContact ?? 'NONE',
          smsConsent: dto.preferredContact === 'SMS' && dto.smsConsent === true,
        };

    const trackingCode = generateTrackingCode();
    const trackingCodeHash = await hashTrackingCode(trackingCode);
    const receivedAt = new Date();
    const scope = referenceScope(receivedAt);

    const complaint = await this.prisma.$transaction(async (tx) => {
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
          status: 'SUBMITTED',
          receivedAt,
          statusChangedAt: receivedAt,
          categoryId: category.id,
          subject: dto.subject,
          description: dto.description,
          region: dto.region,
          locationDetail: dto.locationDetail ?? null,
          relatedOffice: dto.relatedOffice ?? null,
          isAnonymous: dto.isAnonymous,
          ...identity,
          preferredLanguage: dto.preferredLanguage ?? 'en',
          trackingCodeHash,
        },
        select: { id: true, referenceNumber: true, receivedAt: true },
      });

      await this.audit.record(tx, {
        actorType: 'PUBLIC',
        action: 'complaint.submitted',
        entityType: 'complaint',
        entityId: created.id,
        // No personal data or free text in the audit trail; those stay on the complaint.
        after: {
          referenceNumber: created.referenceNumber,
          channel: 'WEB',
          status: 'SUBMITTED',
          categoryId: category.id,
          categoryCode: category.code,
          sensitive: category.isSensitive,
          region: dto.region,
          isAnonymous: dto.isAnonymous,
          preferredContact: identity.preferredContact,
        },
        meta,
      });

      return created;
    });

    this.logger.log({ referenceNumber: complaint.referenceNumber }, 'Web complaint submitted');
    return {
      referenceNumber: complaint.referenceNumber,
      trackingCode,
      submittedAt: complaint.receivedAt.toISOString(),
    };
  }

  /** The complainant's view of a complaint, given its reference number and tracking code. */
  async track(dto: TrackComplaintDto, meta: RequestMeta): Promise<PublicComplaintStatus> {
    const referenceNumber = normalizeReferenceNumber(dto.referenceNumber);
    const complaint = await this.prisma.complaint.findUnique({
      where: { referenceNumber },
      include: { category: { include: { parent: true } } },
    });

    if (!complaint) {
      await verifyTrackingCode(dto.trackingCode, DUMMY_TRACKING_HASH);
      throw new NotFoundException({ code: 'COMPLAINT_NOT_FOUND', message: NOT_FOUND_MESSAGE });
    }

    const now = new Date();
    if (complaint.trackingLockedUntil && complaint.trackingLockedUntil > now) {
      throw this.trackingLocked(complaint.trackingLockedUntil);
    }

    if (!(await verifyTrackingCode(dto.trackingCode, complaint.trackingCodeHash))) {
      await this.recordFailedAttempt(complaint.id, referenceNumber, now, meta);
      throw new NotFoundException({ code: 'COMPLAINT_NOT_FOUND', message: NOT_FOUND_MESSAGE });
    }

    if (complaint.trackingFailedAttempts > 0) {
      await this.prisma.complaint.update({
        where: { id: complaint.id },
        data: { trackingFailedAttempts: 0, trackingLockedUntil: null },
      });
    }

    const { category } = complaint;
    const leaf = { en: category.nameEn, am: category.nameAm };
    const parent = category.parent
      ? { en: category.parent.nameEn, am: category.parent.nameAm }
      : null;
    return {
      referenceNumber: complaint.referenceNumber,
      status: complaint.status,
      submittedAt: complaint.receivedAt.toISOString(),
      lastUpdatedAt: complaint.statusChangedAt.toISOString(),
      subject: complaint.subject,
      category: parent ?? leaf,
      subcategory: parent ? leaf : null,
      expectedResolutionAt: null,
      response: null,
    };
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
