import { Injectable, Logger, type OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { ComplainantUpdates } from '../complaints/complainant-updates.js';
import type { Env } from '../config/env.js';
import { SmsService } from './sms.service.js';
import { toParts } from './sms-parts.js';

/** Sends application-originated SMS through Kannel's local HTTP sendsms interface. */
@Injectable()
export class KannelGateway implements OnModuleInit {
  private readonly logger = new Logger(KannelGateway.name);

  constructor(
    private readonly config: ConfigService<Env, true>,
    private readonly sms: SmsService,
    private readonly updates: ComplainantUpdates,
  ) {}

  get enabled(): boolean {
    return Boolean(
      this.config.get('KANNEL_SENDSMS_URL', { infer: true }) &&
      this.config.get('KANNEL_USERNAME', { infer: true }) &&
      this.config.get('KANNEL_PASSWORD', { infer: true }) &&
      this.config.get('KANNEL_FROM', { infer: true }),
    );
  }

  onModuleInit(): void {
    if (!this.enabled) {
      this.logger.warn('Kannel outbound SMS is disabled; Kannel settings are incomplete');
      return;
    }
    this.updates.listen((complaintId) => this.sendCaseUpdate(complaintId));
    void this.sendQueuedUpdates();
  }

  /** Sends one SMS via Kannel. Returns true only when Kannel accepts it. */
  async send(to: string, text: string): Promise<boolean> {
    if (!this.enabled) {
      this.logger.error('Cannot send SMS: Kannel settings are incomplete');
      return false;
    }

    const endpoint = this.config.get('KANNEL_SENDSMS_URL', { infer: true });
    const username = this.config.get('KANNEL_USERNAME', { infer: true });
    const password = this.config.get('KANNEL_PASSWORD', { infer: true });
    const from = this.config.get('KANNEL_FROM', { infer: true });
    if (!endpoint || !username || !password || !from) return false;
    // Kannel's sendsms reads its fields from the query string: a form POST is refused with
    // "Invalid content-type". The interface listens only on the host and the Docker network.
    const url = new URL(endpoint);
    url.search = new URLSearchParams({
      username,
      password,
      from,
      to,
      text,
      // UCS-2, converted by Kannel from UTF-8: required for Amharic.
      coding: '2',
      charset: 'UTF-8',
    }).toString();

    try {
      const response = await fetch(url, { signal: AbortSignal.timeout(15_000) });
      const body = (await response.text()).trim();
      // "0: Accepted for delivery", or "3: Queued for later delivery" while the SMSC link is down.
      const accepted = response.ok && /^[03]\s*:/.test(body);
      if (!accepted) {
        this.logger.error(
          { status: response.status, response: body.slice(0, 160) },
          'Kannel refused an SMS',
        );
      }
      return accepted;
    } catch (error) {
      this.logger.error({ err: error }, 'Could not reach Kannel sendsms HTTP endpoint');
      return false;
    }
  }

  private async sendCaseUpdate(complaintId: string): Promise<void> {
    const update = await this.sms.caseUpdate(complaintId);
    if (!update) return;
    const accepted = await this.send(update.number, update.text);
    await this.sms.recordUpdate(complaintId, accepted ? [] : null, toParts(update.text).length);
    if (!accepted) {
      await this.sms.queueUpdate(complaintId);
      this.logger.warn('Case update queued because Kannel did not accept it');
    }
  }

  private async sendQueuedUpdates(): Promise<void> {
    const ids = await this.sms.queuedUpdates();
    for (const id of ids) {
      await this.sendCaseUpdate(id);
    }
  }
}
