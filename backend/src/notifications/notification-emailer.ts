import {
  Injectable,
  Logger,
  type OnApplicationBootstrap,
  type OnModuleDestroy,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { createTransport, type Transporter } from 'nodemailer';
import type { NotificationKind } from '../../generated/prisma/index.js';
import type { Env } from '../config/env.js';
import { PrismaService } from '../prisma/prisma.service.js';

/** How often new notifications are looked for. Several in that time go out as one email. */
const POLL_MS = 30_000;
/** Notifications older than this are not emailed (e.g. made while email was off). */
const FRESH_MS = 60 * 60_000;
/** Most notifications handled in one round. */
const BATCH = 200;

/** What each notification says, as in the app's bell (staff work in English). */
const SAYS: Record<NotificationKind, (ref: string) => string> = {
  NEW_COMPLAINT: (ref) => `New complaint ${ref} was submitted`,
  ASSIGNED: (ref) => `${ref} was assigned to you`,
  RESOLUTION_PROPOSED: (ref) => `A resolution was proposed on ${ref}`,
  RESOLUTION_APPROVED: (ref) => `${ref}, which you investigated, was resolved`,
  SENT_BACK: (ref) => `${ref} was sent back to you for more work`,
  REOPENED: (ref) => `${ref} was reopened`,
  AWAITING_DECISION: (ref) => `${ref} is waiting for your decision`,
  DECISION_MADE: (ref) => `A decision was made on ${ref}: carry it out`,
  MORE_INVESTIGATION: (ref) => `The senior managers asked for more investigation on ${ref}`,
  DUE_SOON: (ref) => `${ref} is close to its target date`,
  OVERDUE: (ref) => `${ref} is past its target date`,
  INFO_RECEIVED: (ref) => `The complainant answered on ${ref}`,
  COMMITTEE_ADDED: (ref) => `You were added to the committee on ${ref}`,
  OPINION_GIVEN: (ref) => `A committee member gave their opinion on ${ref}`,
  APPEAL_RECEIVED: (ref) => `The complainant appealed the outcome of ${ref}`,
  CASE_ASSIGNED: (ref) => `${ref} was assigned for investigation`,
};

const escapeHtml = (text: string) => text.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

interface Pending {
  id: string;
  kind: NotificationKind;
  complaintId: string;
  referenceNumber: string;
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
          recipient: { isActive: true },
        },
        orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
        take: BATCH,
        select: {
          id: true,
          kind: true,
          complaintId: true,
          referenceNumber: true,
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
    const appUrl = this.get('APP_URL')?.replace(/\/+$/, '');
    const lines = person.items.map((item) => ({
      text: SAYS[item.kind](item.referenceNumber),
      link: appUrl ? `${appUrl}/complaints/${item.complaintId}` : null,
    }));
    const subject =
      lines.length === 1 ? lines[0].text : `${lines.length} updates in the complaints system`;
    const signIn = appUrl ? `${appUrl}/login` : null;

    const text = [
      `Hello ${person.name},`,
      '',
      ...lines.map((line) => (line.link ? `- ${line.text}\n  ${line.link}` : `- ${line.text}`)),
      '',
      signIn
        ? `Sign in to see the details: ${signIn}`
        : 'Sign in to the system to see the details.',
      '',
      'You get this email because you have a staff account in the complaints system.',
    ].join('\n');
    const html = `<p>Hello ${escapeHtml(person.name)},</p>
<ul>${lines
      .map((line) =>
        line.link
          ? `<li><a href="${escapeHtml(line.link)}">${escapeHtml(line.text)}</a></li>`
          : `<li>${escapeHtml(line.text)}</li>`,
      )
      .join('')}</ul>
<p>${
      signIn
        ? `<a href="${escapeHtml(signIn)}">Sign in</a> to see the details.`
        : 'Sign in to the system to see the details.'
    }</p>
<p style="color:#555;font-size:13px">You get this email because you have a staff account in the complaints system.</p>`;

    try {
      await this.transport?.sendMail({
        from: this.get('MAIL_FROM'),
        to: person.email,
        subject,
        text,
        html,
      });
    } catch (error) {
      // Left unmarked, so the next round tries again (until it is an hour old).
      this.logger.warn(
        { reason: error instanceof Error ? error.message : String(error), count: lines.length },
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
