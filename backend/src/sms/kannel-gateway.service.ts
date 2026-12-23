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
    const url = new URL(endpoint);
    const form = new URLSearchParams({
      username,
      password,
      from,
      to,
      text,
      // Kannel coding=2 means UCS-2; required for Amharic and other Unicode replies.
      coding: '2',
    });

    try {
      const response = await fetch(url, {
        method: 'POST',
        headers: { 'content-type': 'application/x-www-form-urlencoded' },
        body: form,
        signal: AbortSignal.timeout(15_000),
      });
      const body = (await response.text()).trim();
      const accepted = response.ok && /^0\s*:/.test(body);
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


