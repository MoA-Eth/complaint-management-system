import {
  Injectable,
  Logger,
  type OnApplicationBootstrap,
  type OnModuleInit,
  type OnModuleDestroy,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import smpp, { type Pdu, type Session } from 'smpp';
import { ComplainantUpdates } from '../complaints/complainant-updates.js';
import type { Env } from '../config/env.js';
import {
  isDeliveryReceipt,
  PartsJoiner,
  readIncoming,
  readReceipt,
  toParts,
  UCS2,
} from './sms-parts.js';
import { readCommand, replies } from './sms-text.js';
import { SmsService } from './sms.service.js';

/** Keep-alive interval: operators usually drop links that are silent for a minute or more. */
const ENQUIRE_LINK_MS = 30_000;
/** Requests from the SMS centre the link answers itself; anything else is logged. */
const HANDLED = new Set(['deliver_sm', 'enquire_link', 'unbind', 'generic_nack']);
const FIRST_RETRY_MS = 5_000;
const MAX_RETRY_MS = 5 * 60_000;

/** International numbering (TON 1, NPI 1 = E.164), used for complainants' mobiles. */
const INTERNATIONAL = 1;

/** Why the link is down, for the administrators' SMS card. */
export type SmsLinkProblem = 'UNREACHABLE' | 'BIND_REFUSED';

/** Where a reply goes: back to the sender, from the number they wrote to, in their numbering. */
interface ReplyTo {
  number: string;
  ton: number;
  npi: number;
  shortCode: string;
  shortCodeTon: number;
  shortCodeNpi: number;
}

const num = (value: unknown, fallback = 0) => (typeof value === 'number' ? value : fallback);
const str = (value: unknown) => (typeof value === 'string' ? value : '');

/**
 * The link to the operator's SMS centre: one SMPP transceiver bind that receives messages sent to
 * the short code and sends the replies. Off unless SMPP_HOST, SMPP_SYSTEM_ID, SMPP_PASSWORD and
 * SMS_SHORT_CODE are all set. Reconnects on its own, waiting longer after each failure.
 *
 * Never logs phone numbers, message text or the password.
 */
@Injectable()
export class SmppLink implements OnModuleInit, OnApplicationBootstrap, OnModuleDestroy {
  private readonly logger = new Logger(SmppLink.name);
  private readonly joiner = new PartsJoiner();
  private session: Session | null = null;
  private bound = false;
  private boundAt: Date | null = null;
  private problem: { kind: SmsLinkProblem; at: Date } | null = null;
  private stopping = false;
  private retryMs = FIRST_RETRY_MS;
  private retryTimer: NodeJS.Timeout | null = null;

  constructor(
    private readonly config: ConfigService<Env, true>,
    private readonly sms: SmsService,
    private readonly updates: ComplainantUpdates,
  ) {}

  get enabled(): boolean {
    const get = <K extends keyof Env>(key: K) => this.config.get(key, { infer: true });
    return Boolean(
      get('SMPP_HOST') && get('SMPP_SYSTEM_ID') && get('SMPP_PASSWORD') && get('SMS_SHORT_CODE'),
    );
  }

  /** True while bound to the SMS centre. */
  get isBound(): boolean {
    return this.bound;
  }

  /** When the link was bound, and the last reason it was not. */
  get state(): {
    boundAt: Date | null;
    problem: { kind: SmsLinkProblem; at: Date } | null;
  } {
    return { boundAt: this.bound ? this.boundAt : null, problem: this.problem };
  }

  onModuleInit(): void {
    if (this.enabled) this.updates.listen((complaintId) => this.sendUpdate(complaintId));
  }

  onApplicationBootstrap(): void {
    if (!this.enabled) {
      this.logger.log('SMS intake is off (SMPP settings or short code not set)');
      return;
    }
    this.connect();
  }

  onModuleDestroy(): void {
    this.stopping = true;
    if (this.retryTimer) clearTimeout(this.retryTimer);
    this.joiner.clear();
    const session = this.session;
    if (!session) return;
    if (this.bound) session.unbind(() => session.close());
    else session.destroy();
  }

  private connect(): void {
    const host = this.config.get('SMPP_HOST', { infer: true });
    const port = this.config.get('SMPP_PORT', { infer: true });
    this.logger.log({ host, port }, 'Connecting to the SMS centre');

    const session = smpp.connect({
      url: `smpp://${host}:${port}`,
      auto_enquire_link_period: ENQUIRE_LINK_MS,
      connectTimeout: 15_000,
    });
    this.session = session;

    session.on('connect', () => {
      session.bind_transceiver(
        {
          system_id: this.config.get('SMPP_SYSTEM_ID', { infer: true }),
          password: this.config.get('SMPP_PASSWORD', { infer: true }),
          system_type: this.config.get('SMPP_SYSTEM_TYPE', { infer: true }),
        },
        (pdu) => {
          if (pdu.command_status === 0) {
            this.bound = true;
            this.boundAt = new Date();
            this.problem = null;
            this.retryMs = FIRST_RETRY_MS;
            this.logger.log('Bound to the SMS centre; SMS intake is on');
            this.sendQueued().catch((error: unknown) =>
              this.logger.error({ err: error }, 'Could not send waiting case updates'),
            );
          } else {
            this.logger.error(
              { commandStatus: `0x${pdu.command_status.toString(16)}` },
              'The SMS centre refused the bind (check system ID, password, allowed IP)',
            );
            this.problem = { kind: 'BIND_REFUSED', at: new Date() };
            session.close();
          }
        },
      );
    });

    // Any other request from the SMS centre, by name only, so what arrives can be traced.
    session.on('pdu', (pdu: Pdu) => {
      if (pdu.command.endsWith('_resp') || HANDLED.has(pdu.command)) return;
      this.logger.warn({ command: pdu.command }, 'Unexpected request from the SMS centre');
    });

    session.on('deliver_sm', (pdu: Pdu) => {
      // Acknowledge at once, so the SMS centre does not send it again.
      session.send(pdu.response());
      this.onDeliver(pdu).catch((error: unknown) =>
        this.logger.error({ err: error }, 'Could not handle an SMS'),
      );
    });

    // The SMS centre's own "are you there?" check. Unanswered, it takes the link for dead and
    // stops passing on messages from phones, while still accepting ours.
    session.on('enquire_link', (pdu: Pdu) => {
      session.send(pdu.response());
    });

    session.on('unbind', (pdu: Pdu) => {
      session.send(pdu.response());
      session.close();
    });

    session.on('error', (error: Error) => {
      this.logger.warn({ reason: error.message }, 'SMS centre link error');
      if (!this.bound && this.problem?.kind !== 'BIND_REFUSED') {
        this.problem = { kind: 'UNREACHABLE', at: new Date() };
      }
    });

    session.on('close', () => {
      this.bound = false;
      if (this.stopping) return;
      this.logger.warn({ retryInSeconds: this.retryMs / 1000 }, 'SMS centre link closed');
      this.retryTimer = setTimeout(() => this.connect(), this.retryMs);
      this.retryTimer.unref();
      this.retryMs = Math.min(this.retryMs * 2, MAX_RETRY_MS);
    });
  }

  private async onDeliver(pdu: Pdu): Promise<void> {
    // One line per arrival, never the number or the text: what kind it is and how it is coded.
    const { part: arrived } = readIncoming(pdu);
    this.logger.log(
      {
        receipt: isDeliveryReceipt(pdu),
        esmClass: pdu.esm_class,
        dataCoding: pdu.data_coding,
        hasSender: Boolean(str(pdu.source_addr)),
        to: str(pdu.destination_addr),
        part: arrived ? `${arrived.number}/${arrived.total}` : null,
      },
      'Message from the SMS centre',
    );
    if (isDeliveryReceipt(pdu)) {
      const { messageId, status } = readReceipt(pdu);
      if (messageId && status) await this.sms.recordDelivery(messageId, status);
      return;
    }

    const sender = str(pdu.source_addr);
    if (!sender) return;
    const { text: piece, part } = readIncoming(pdu);
    const text = part ? this.joiner.add(sender, part, piece) : piece;
    if (text === null) return; // waiting for the other parts

    let reply: string | null;
    try {
      reply = await this.sms.handle(sender, text);
    } catch (error) {
      this.logger.error({ err: error }, 'Could not handle an SMS; asked the sender to try again');
      reply = replies.failed(readCommand(text).language);
    }
    if (!reply) return;
    const sent = await this.send(reply, {
      number: sender,
      ton: num(pdu.source_addr_ton),
      npi: num(pdu.source_addr_npi),
      shortCode:
        str(pdu.destination_addr) || this.config.get('SMS_SHORT_CODE', { infer: true }) || '',
      shortCodeTon: num(pdu.dest_addr_ton),
      shortCodeNpi: num(pdu.dest_addr_npi),
    });
    if (sent) await this.sms.recordReply(sent, toParts(reply).length);
  }

  /** Texts a complainant who reported by SMS that their case moved; kept for later if offline. */
  private async sendUpdate(complaintId: string): Promise<void> {
    const update = await this.sms.caseUpdate(complaintId);
    if (!update) return;
    if (!this.bound) {
      await this.sms.queueUpdate(complaintId);
      this.logger.warn('Case update kept until the SMS centre link is back');
      return;
    }
    const sent = await this.send(update.text, {
      number: update.number,
      ton: INTERNATIONAL,
      npi: INTERNATIONAL,
      shortCode: this.config.get('SMS_SHORT_CODE', { infer: true }) ?? '',
      shortCodeTon: this.config.get('SMS_SHORT_CODE_TON', { infer: true }),
      shortCodeNpi: this.config.get('SMS_SHORT_CODE_NPI', { infer: true }),
    });
    await this.sms.recordUpdate(complaintId, sent, toParts(update.text).length);
  }

  /** Sends the updates that waited while the link was down, each built from the case as it is now. */
  private async sendQueued(): Promise<void> {
    const ids = await this.sms.queuedUpdates();
    if (ids.length > 0) this.logger.log({ count: ids.length }, 'Sending waiting case updates');
    for (const id of ids) {
      if (!this.bound) return;
      await this.sendUpdate(id);
    }
  }

  /** The SMS centre's ids for the parts, or null if it was not sent. */
  private async send(text: string, to: ReplyTo): Promise<string[] | null> {
    const session = this.session;
    if (!session || !this.bound) {
      this.logger.warn('SMS not sent: not connected to the SMS centre');
      return null;
    }
    const parts = toParts(text);
    const ids: string[] = [];
    for (const [index, part] of parts.entries()) {
      const pdu = await new Promise<Pdu>((resolve) => {
        session.submit_sm(
          {
            source_addr: to.shortCode,
            source_addr_ton: to.shortCodeTon,
            source_addr_npi: to.shortCodeNpi,
            destination_addr: to.number,
            dest_addr_ton: to.ton,
            dest_addr_npi: to.npi,
            data_coding: UCS2,
            esm_class: part.esm_class,
            short_message: part.short_message,
            // Ask for a delivery report on the last part only.
            registered_delivery: index === parts.length - 1 ? 1 : 0,
          },
          resolve,
        );
      });
      if (pdu.command_status !== 0) {
        this.logger.error(
          { commandStatus: `0x${pdu.command_status.toString(16)}` },
          'The SMS centre refused a message',
        );
        return null;
      }
      ids.push(str(pdu.message_id));
    }
    return ids;
  }
}
