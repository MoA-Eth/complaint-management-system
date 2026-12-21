import { createHash, randomBytes } from 'node:crypto';
import { HttpException, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { SmsRequest } from '../../generated/prisma/index.js';
import { ComplaintsService } from '../complaints/complaints.service.js';
import { normalizeEthiopianMobile } from '../complaints/phone.js';
import type { Env } from '../config/env.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { MIN_DESCRIPTION, readCommand, replies } from './sms-text.js';

/** The same text from the same number within this time is a repeat delivery, not a new report. */
const REPEAT_WINDOW_MS = 10 * 60_000;
const HOUR_MS = 3_600_000;
/** Tracking paused after repeated wrong codes (HTTP 429 from the complaints service). */
const TOO_MANY_REQUESTS = 429;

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
    if (this.isRepeatOrTooMany(sender, text)) {
      await this.record('IGNORED');
      this.logger.warn('SMS ignored: a repeat, or too many messages from one number');
      return null;
    }

    const command = readCommand(text);
    const lang = command.language;
    switch (command.type) {
      case 'report': {
        const request: SmsRequest = command.kind === 'TIP' ? 'TIP' : 'COMPLAINT';
        if (command.description.length < MIN_DESCRIPTION) {
          await this.record(request);
          return replies.tooShort(lang);
        }
        // A complaint is answered by phone, so it needs a number we can call back.
        const phone = normalizeEthiopianMobile(sender);
        if (command.kind === 'COMPLAINT' && !phone) {
          await this.record(request);
          return replies.needsMobile(lang);
        }
        const report = await this.complaints.submitSms({
          kind: command.kind,
          description: command.description,
          phone,
          language: lang,
        });
        // A tip stays anonymous: the message log does not point to it.
        await this.record(request, command.kind === 'TIP' ? null : report.id);
        return replies.received(lang, report.referenceNumber, report.trackingCode);
      }
      case 'status': {
        await this.record('STATUS');
        try {
          const status = await this.complaints.track(
            { trackingCode: command.trackingCode },
            { ipAddress: null, userAgent: 'sms', requestId: null },
          );
          return replies.status(lang, status.referenceNumber, status.status);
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

  private isRepeatOrTooMany(sender: string, text: string): boolean {
    const now = Date.now();
    const fingerprint = (value: string) =>
      createHash('sha256').update(this.memoryKey).update(value).digest('base64');
    const who = fingerprint(normalizeEthiopianMobile(sender) ?? sender);
    const what = fingerprint(text.replace(/\s+/g, ' ').trim());

    const entry = this.recent.get(who) ?? { times: [], texts: new Map<string, number>() };
    entry.times = entry.times.filter((time) => now - time < HOUR_MS);
    for (const [key, time] of entry.texts)
      if (now - time >= REPEAT_WINDOW_MS) entry.texts.delete(key);

    const blocked = entry.texts.has(what) || entry.times.length >= this.maxPerHour;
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

  private async record(request: SmsRequest, complaintId: string | null = null): Promise<void> {
    await this.prisma.smsMessage.create({ data: { direction: 'IN', request, complaintId } });
  }
}
