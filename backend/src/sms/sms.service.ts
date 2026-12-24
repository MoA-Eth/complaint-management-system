import { createHash, randomBytes } from 'node:crypto';
import { HttpException, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { SmsRequest } from '../../generated/prisma/index.js';
import { ComplaintsService } from '../complaints/complaints.service.js';
import { normalizeEthiopianMobile } from '../complaints/phone.js';
import type { Env } from '../config/env.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { caseUpdate, MIN_DESCRIPTION, readCommand, replies } from './sms-text.js';

/** The same text from the same number within this time is a repeat delivery, not a new report. */
const REPEAT_WINDOW_MS = 10 * 60_000;
const HOUR_MS = 3_600_000;
/** Tracking paused after repeated wrong codes (HTTP 429 from the complaints service). */
const TOO_MANY_REQUESTS = 429;
const DAY_MS = 24 * HOUR_MS;
/** An update that could not go out (link down) is sent on reconnecting, if this recent. */
const QUEUE_DAYS = 3;
/** Marks an update waiting for the link to come back. */
export const QUEUED = 'QUEUED';
/** Marks a message the SMS centre would not take. */
export const REFUSED = 'REFUSED';

/** A case update ready to send: an Ethiopian mobile in international digits, and the text. */
export interface CaseUpdateMessage {
  number: string;
  text: string;
}

/** How messages went in one period. Counts only: no numbers or text. */
/** Why an incoming message was not answered. */
export type SmsIgnoredReason = 'REPEAT' | 'HOURLY_LIMIT';

export interface SmsPeriod {
  days: number;
  received: Record<SmsRequest, number>;
  /** The ignored messages by reason (older ones, from before reasons were kept, are in neither). */
  ignored: Record<SmsIgnoredReason, number>;
  replies: number;
  updates: number;
  delivery: { delivered: number; failed: number; pending: number; waiting: number };
}

/**
 * What happens to a message someone texts to the short code: a tip or complaint is registered, a
 * tracking code gets the report's status, anything else gets the help text.
 *
 * Rate limits and repeat detection are kept in memory only, under a hash with a key made fresh at
 * every start, so nothing stored links a phone number to a message or a tip.
 */
@Injectable()
export class SmsService {
  private readonly logger = new Logger(SmsService.name);
  private readonly maxPerHour: number;
  private readonly memoryKey = randomBytes(32);
  /** Per sender: when they last wrote, and recent text fingerprints with their times. */
  private readonly recent = new Map<string, { times: number[]; texts: Map<string, number> }>();

  constructor(
    private readonly prisma: PrismaService,
    private readonly complaints: ComplaintsService,
    config: ConfigService<Env, true>,
  ) {
    this.maxPerHour = config.get('SMS_MAX_PER_HOUR', { infer: true });
  }

  /** The reply for one message from a phone, or null to send nothing. */
  async handle(sender: string, text: string): Promise<string | null> {
    const command = readCommand(text);
    // A status check creates nothing, so asking again soon is answered; it still counts towards
    // the hourly limit.
    const ignored = this.isRepeatOrTooMany(sender, text, command.type !== 'status');
    if (ignored) {
      await this.record('IGNORED', null, ignored);
      // No number or text in the log: only why, and what kind of message it was.
      this.logger.warn(
        { reason: ignored, request: command.type },
        ignored === 'REPEAT'
          ? 'SMS ignored: the same text from the same number within 10 minutes'
          : `SMS ignored: more than ${this.maxPerHour} messages from one number in an hour`,
      );
      return null;
    }

    const lang = command.language;
    switch (command.type) {
      case 'report': {
        // A complaint is answered by phone, so it needs a number we can call back. A message with
        // no keyword from any other number is still kept, as an anonymous tip.
        const phone = normalizeEthiopianMobile(sender);
        const kind = command.free && !phone ? 'TIP' : command.kind;
        const request: SmsRequest = kind === 'TIP' ? 'TIP' : 'COMPLAINT';
        if (command.description.length < MIN_DESCRIPTION) {
          await this.record(request);
          return replies.tooShort(lang);
        }
        if (kind === 'COMPLAINT' && !phone) {
          await this.record(request);
          return replies.needsMobile(lang);
        }
        const report = await this.complaints.submitSms({
          kind,
          description: command.description,
          phone,
          language: lang,
        });
        // A tip stays anonymous: the message log does not point to it.
        await this.record(request, kind === 'TIP' ? null : report.id);
        return replies.received(lang, report.trackingCode);
      }
      case 'status': {
        await this.record('STATUS');
        try {
          const status = await this.complaints.track(
            { trackingCode: command.trackingCode },
            { ipAddress: null, userAgent: 'sms', requestId: null },
          );
          // A tracking code has no Amharic letters: answer in the language the report was made in.
          const report = await this.prisma.complaint.findUnique({
            where: { referenceNumber: status.referenceNumber },
            select: { preferredLanguage: true },
          });
          const statusLang = report?.preferredLanguage === 'am' ? 'am' : lang;
          return replies.status(statusLang, status.referenceNumber, status.status);
        } catch (error) {
          if (error instanceof NotFoundException) return replies.notFound(lang);
          if (error instanceof HttpException && error.getStatus() === TOO_MANY_REQUESTS) {
            return replies.locked(lang);
          }
          throw error;
        }
      }
      case 'help':
        break;
    }
    await this.record('HELP');
    return replies.help();
  }

  /**
   * The update for a complainant who texted in, built from the case as it is now. Null for tips,
   * web reports and anyone who did not agree to SMS.
   */
  async caseUpdate(complaintId: string): Promise<CaseUpdateMessage | null> {
    const complaint = await this.prisma.complaint.findUnique({
      where: { id: complaintId },
      select: {
        referenceNumber: true,
        status: true,
        channel: true,
        kind: true,
        isAnonymous: true,
        complainantPhone: true,
        preferredContact: true,
        smsConsent: true,
        preferredLanguage: true,
        infoRequest: true,
        publicResponse: true,
      },
    });
    if (
      !complaint ||
      complaint.channel !== 'SMS' ||
      complaint.kind !== 'COMPLAINT' ||
      complaint.isAnonymous ||
      complaint.preferredContact !== 'SMS' ||
      !complaint.smsConsent ||
      !complaint.complainantPhone
    ) {
      return null;
    }
    const phone = normalizeEthiopianMobile(complaint.complainantPhone);
    if (!phone) return null;
    // An open question to the complainant comes first; otherwise the outcome, once there is one.
    const asking = Boolean(complaint.infoRequest);
    const detail = asking
      ? complaint.infoRequest
      : ['RESOLVED', 'REFERRED', 'CLOSED', 'REJECTED', 'DUPLICATE'].includes(complaint.status)
        ? complaint.publicResponse
        : null;
    const lang = complaint.preferredLanguage === 'am' ? 'am' : 'en';
    return {
      number: phone.slice(1),
      text: caseUpdate(lang, complaint.referenceNumber, complaint.status, detail, asking),
    };
  }

  /** Keeps an update for when the link is back (once per case: it is rebuilt when sent). */
  async queueUpdate(complaintId: string): Promise<void> {
    const waiting = await this.prisma.smsMessage.count({
      where: { direction: 'OUT', complaintId, deliveryStatus: QUEUED },
    });
    if (waiting > 0) return;
    await this.prisma.smsMessage.create({
      data: { direction: 'OUT', complaintId, deliveryStatus: QUEUED },
    });
  }

  /** Cases with an update waiting; older ones are dropped as no longer useful. */
  async queuedUpdates(): Promise<string[]> {
    await this.prisma.smsMessage.updateMany({
      where: {
        direction: 'OUT',
        deliveryStatus: QUEUED,
        createdAt: { lt: new Date(Date.now() - QUEUE_DAYS * DAY_MS) },
      },
      data: { deliveryStatus: 'EXPIRED' },
    });
    const rows = await this.prisma.smsMessage.findMany({
      where: { direction: 'OUT', deliveryStatus: QUEUED, complaintId: { not: null } },
      select: { complaintId: true },
      orderBy: { createdAt: 'asc' },
    });
    return [...new Set(rows.map((row) => row.complaintId).filter((id) => id !== null))];
  }

  /** Notes an update that went out (or was refused), settling any waiting one for the case. */
  async recordUpdate(
    complaintId: string,
    messageIds: string[] | null,
    parts: number,
  ): Promise<void> {
    const data = {
      smscMessageId: messageIds?.at(-1)?.slice(0, 65) ?? null,
      deliveryStatus: messageIds ? null : REFUSED,
      parts,
    };
    const settled = await this.prisma.smsMessage.updateMany({
      where: { direction: 'OUT', complaintId, deliveryStatus: QUEUED },
      data,
    });
    if (settled.count === 0) {
      await this.prisma.smsMessage.create({ data: { direction: 'OUT', complaintId, ...data } });
    }
  }

  /** The last day and the last week, for the administrators' SMS card. */
  async periods(): Promise<SmsPeriod[]> {
    return Promise.all([1, 7].map((days) => this.period(days)));
  }

  private async period(days: number): Promise<SmsPeriod> {
    const createdAt = { gte: new Date(Date.now() - days * DAY_MS) };
    const [incoming, ignoredRows, outgoing] = await Promise.all([
      this.prisma.smsMessage.groupBy({
        by: ['request'],
        where: { direction: 'IN', createdAt },
        _count: { _all: true },
      }),
      this.prisma.smsMessage.groupBy({
        by: ['ignoredReason'],
        where: { direction: 'IN', request: 'IGNORED', createdAt },
        _count: { _all: true },
      }),
      this.prisma.smsMessage.groupBy({
        by: ['deliveryStatus', 'complaintId'],
        where: { direction: 'OUT', createdAt },
        _count: { _all: true },
      }),
    ]);
    const received: Record<SmsRequest, number> = {
      TIP: 0,
      COMPLAINT: 0,
      STATUS: 0,
      HELP: 0,
      IGNORED: 0,
    };
    for (const row of incoming) if (row.request) received[row.request] += row._count._all;
    const ignored: Record<SmsIgnoredReason, number> = { REPEAT: 0, HOURLY_LIMIT: 0 };
    for (const row of ignoredRows) {
      if (row.ignoredReason === 'REPEAT' || row.ignoredReason === 'HOURLY_LIMIT') {
        ignored[row.ignoredReason] += row._count._all;
      }
    }
    const result: SmsPeriod = {
      days,
      received,
      ignored,
      replies: 0,
      updates: 0,
      delivery: { delivered: 0, failed: 0, pending: 0, waiting: 0 },
    };
    for (const row of outgoing) {
      const count = row._count._all;
      // Replies are never linked to a case; updates always are.
      if (row.complaintId) result.updates += count;
      else result.replies += count;
      if (row.deliveryStatus === 'DELIVRD') result.delivery.delivered += count;
      else if (row.deliveryStatus === QUEUED) result.delivery.waiting += count;
      else if (row.deliveryStatus === null) result.delivery.pending += count;
      else result.delivery.failed += count;
    }
    return result;
  }

  /** Notes a reply that went out, with the SMS centre's id for its delivery report. */
  async recordReply(messageIds: string[], parts: number): Promise<void> {
    await this.prisma.smsMessage.create({
      data: {
        direction: 'OUT',
        // The last part's id: its delivery report tells whether the whole message arrived.
        smscMessageId: messageIds.at(-1)?.slice(0, 65) ?? null,
        parts,
      },
    });
  }

  /** Stores the final state from a delivery report, e.g. DELIVRD or UNDELIV. */
  async recordDelivery(messageId: string, status: string): Promise<void> {
    await this.prisma.smsMessage.updateMany({
      where: { direction: 'OUT', smscMessageId: messageId.slice(0, 65) },
      data: { deliveryStatus: status.slice(0, 16) },
    });
  }

  /** Why this message should not be answered, or null to answer it. Records it either way. */
  private isRepeatOrTooMany(
    sender: string,
    text: string,
    checkRepeats = true,
  ): SmsIgnoredReason | null {
    const now = Date.now();
    const fingerprint = (value: string) =>
      createHash('sha256').update(this.memoryKey).update(value).digest('base64');
    const who = fingerprint(normalizeEthiopianMobile(sender) ?? sender);
    const what = fingerprint(text.replace(/\s+/g, ' ').trim());

    const entry = this.recent.get(who) ?? { times: [], texts: new Map<string, number>() };
    entry.times = entry.times.filter((time) => now - time < HOUR_MS);
    for (const [key, time] of entry.texts)
      if (now - time >= REPEAT_WINDOW_MS) entry.texts.delete(key);

    const blocked: SmsIgnoredReason | null =
      entry.times.length >= this.maxPerHour
        ? 'HOURLY_LIMIT'
        : checkRepeats && entry.texts.has(what)
          ? 'REPEAT'
          : null;
    entry.times.push(now);
    entry.texts.set(what, now);
    this.recent.set(who, entry);
    this.forgetOld(now);
    return blocked;
  }

  /** Drops senders not heard from in an hour, so the map does not grow without end. */
  private forgetOld(now: number): void {
    if (this.recent.size < 1000) return;
    for (const [key, entry] of this.recent) {
      if (entry.times.every((time) => now - time >= HOUR_MS)) this.recent.delete(key);
    }
  }

  private async record(
    request: SmsRequest,
    complaintId: string | null = null,
    ignoredReason: SmsIgnoredReason | null = null,
  ): Promise<void> {
    await this.prisma.smsMessage.create({
      data: { direction: 'IN', request, complaintId, ignoredReason },
    });
  }
}
