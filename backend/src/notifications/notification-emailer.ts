import {
  Injectable,
  Logger,
  type OnApplicationBootstrap,
  type OnModuleDestroy,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { createTransport, type Transporter } from 'nodemailer';
import type { NotificationKind, ReportKind } from '../../generated/prisma/index.js';
import type { Env } from '../config/env.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { renderNotificationEmail } from './email-template.js';

/** How often new notifications are looked for. Several in that time go out as one email. */
const POLL_MS = 30_000;
/** Notifications older than this are not emailed (e.g. made while email was off). */
const FRESH_MS = 60 * 60_000;
/** Most notifications handled in one round. */
const BATCH = 200;

/**
 * A refusal the mail server will give again (a 5xx reply, such as 550 "Unable to relay"), as
 * opposed to a passing problem (no connection, a 4xx reply) worth trying again.
 */
function isPermanent(error: unknown): boolean {
  const code = (error as { responseCode?: unknown } | null)?.responseCode;
  return typeof code === 'number' && code >= 500 && code < 600;
}

interface Pending {
  id: string;
  kind: NotificationKind;
  complaintId: string;
  referenceNumber: string;
  complaint: { kind: ReportKind };
}

/**
 * Emails a copy of each staff notification, after the change that made it is saved: the
 * notification rows are the queue, so a step that is rolled back sends nothing, and a mail server
 * outage only delays the emails. Notifications for one person in the same round go out as one
 * email.
 *
 * Emails say only what happened and the reference number, never what the report is about (tips
 * are confidential and email may be forwarded or kept on other servers): the case opens in the app.
 */
@Injectable()
export class NotificationEmailer implements OnApplicationBootstrap, OnModuleDestroy {
  private readonly logger = new Logger(NotificationEmailer.name);
  private transport: Transporter | null = null;
  private timer: NodeJS.Timeout | null = null;
  private currentRound: Promise<void> | null = null;
  private runAgain = false;
  /** Notifications the mail server refused for good, with when: not tried again. */
  private readonly refused = new Map<string, number>();

  constructor(
    private readonly prisma: PrismaService,
    private readonly config: ConfigService<Env, true>,
  ) {}

  private get<K extends keyof Env>(key: K): Env[K] {
    return this.config.get(key, { infer: true });
  }

  get enabled(): boolean {
    return Boolean(this.get('SMTP_HOST') && this.get('MAIL_FROM'));
  }

  onApplicationBootstrap(): void {
    if (!this.enabled) {
      this.logger.log('Notification emails are off (SMTP_HOST or MAIL_FROM not set)');
      return;
    }
    const user = this.get('SMTP_USER');
    this.transport = createTransport({
      host: this.get('SMTP_HOST'),
      port: this.get('SMTP_PORT'),
      secure: this.get('SMTP_SECURE'),
      ...(user ? { auth: { user, pass: this.get('SMTP_PASSWORD') ?? '' } } : {}),
    });
    this.logger.log(
      { host: this.get('SMTP_HOST'), port: this.get('SMTP_PORT') },
      'Notification emails are on',
    );
    this.timer = setInterval(() => void this.round(), POLL_MS);
    this.timer.unref();
  }

  onModuleDestroy(): void {
    if (this.timer) clearInterval(this.timer);
    this.transport?.close();
  }

  /** One pass: email everything new, one email per person. */
  async round(): Promise<void> {
    if (!this.transport) return;
    if (this.currentRound) {
      this.runAgain = true;
      await this.currentRound;
      return;
    }
    const currentRound = this.drain();
    this.currentRound = currentRound;
    try {
      await currentRound;
    } finally {
      if (this.currentRound === currentRound) this.currentRound = null;
    }
  }

  private async drain(): Promise<void> {
    do {
      this.runAgain = false;
      await this.sendPending();
    } while (this.runAgain);
  }

  private async sendPending(): Promise<void> {
    try {
      const rows = await this.prisma.notification.findMany({
        where: {
          emailedAt: null,
          createdAt: { gte: new Date(Date.now() - FRESH_MS) },
          ...(this.refused.size > 0 ? { id: { notIn: [...this.refused.keys()] } } : {}),
          recipient: { isActive: true },
        },
        orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
        take: BATCH,
        select: {
          id: true,
          kind: true,
          complaintId: true,
          referenceNumber: true,
          complaint: { select: { kind: true } },
          recipient: { select: { id: true, email: true, fullName: true } },
        },
      });
      const byPerson = new Map<string, { email: string; name: string; items: Pending[] }>();
      for (const { recipient, ...item } of rows) {
        const entry = byPerson.get(recipient.id) ?? {
          email: recipient.email,
          name: recipient.fullName,
          items: [],
        };
        entry.items.push(item);
        byPerson.set(recipient.id, entry);
      }
      for (const person of byPerson.values()) await this.send(person);
    } catch (error) {
      this.logger.error({ err: error }, 'Could not look for notifications to email');
    }
  }

  private async send(person: { email: string; name: string; items: Pending[] }): Promise<void> {
    const appUrl = this.get('APP_URL')?.replace(/\/+$/, '') ?? null;
    const { subject, text, html } = renderNotificationEmail({
      name: person.name,
      appUrl,
      items: person.items.map((item) => ({
        kind: item.kind,
        reportKind: item.complaint.kind,
        referenceNumber: item.referenceNumber,
        link: appUrl ? `${appUrl}/complaints/${item.complaintId}` : null,
      })),
    });

    try {
      await this.transport?.sendMail({
        from: this.get('MAIL_FROM'),
        to: person.email,
        subject,
        text,
        html,
      });
    } catch (error) {
      if (isPermanent(error)) {
        // The server will refuse it again: say so once and stop trying. Kept in memory only, so
        // emailedAt still means "sent", and the list forgets entries once they are too old to send.
        const now = Date.now();
        for (const item of person.items) this.refused.set(item.id, now);
        for (const [id, at] of this.refused) if (now - at > FRESH_MS) this.refused.delete(id);
        this.logger.warn(
          {
            reason: error instanceof Error ? error.message : String(error),
            count: person.items.length,
          },
          'Notification email refused by the mail server; not trying again',
        );
        return;
      }
      // Left unmarked, so the next round tries again (until it is an hour old).
      this.logger.warn(
        {
          reason: error instanceof Error ? error.message : String(error),
          count: person.items.length,
        },
        'Notification email not sent; will retry',
      );
      return;
    }
    await this.prisma.notification.updateMany({
      where: { id: { in: person.items.map((item) => item.id) } },
      data: { emailedAt: new Date() },
    });
  }
}
