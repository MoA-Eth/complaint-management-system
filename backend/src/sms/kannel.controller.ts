import { Public } from '../auth/auth.decorators.js';
import { Controller, Get, Logger, Query, Res } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { Response } from 'express';
import { timingSafeEqual } from 'node:crypto';
import type { Env } from '../config/env.js';
import { SmsService } from './sms.service.js';
import { toParts } from './sms-parts.js';
import { readCommand, replies } from './sms-text.js';

/** Kannel calls this URL for each SMS received on the short code. */
@Controller('sms/kannel')
export class KannelController {
  private readonly logger = new Logger(KannelController.name);

  constructor(
    private readonly config: ConfigService<Env, true>,
    private readonly sms: SmsService,
  ) {}

  @Public()
  @Get('incoming')
  async incoming(
    @Query('token') token: string | undefined,
    @Query('from') from: string | undefined,
    @Query('text') text: string | undefined,
    @Res() response: Response,
  ): Promise<void> {
    const expected = this.config.get('KANNEL_CALLBACK_TOKEN', { infer: true });
    if (!expected || !token || !this.sameSecret(token, expected)) {
      response.status(401).type('text/plain').send('Unauthorized');
      return;
    }
    if (!from?.trim() || typeof text !== 'string') {
      response.status(400).type('text/plain').send('Missing sender or message text');
      return;
    }

    let reply: string | null;
    try {
      reply = await this.sms.handle(from, text);
    } catch (error) {
      this.logger.error({ err: error }, 'Could not process an incoming SMS from Kannel');
      reply = replies.failed(readCommand(text).language);
    }

    if (reply) {
      // Kannel uses this plain-text HTTP response as the SMS reply to the original sender.
      // It then sends the reply over its existing SMPP connection.
      await this.sms.recordReply([], toParts(reply).length);
    }
    response
      .status(200)
      .type('text/plain; charset=utf-8')
      .send(reply ?? '');
  }

  private sameSecret(received: string, expected: string): boolean {
    const a = Buffer.from(received);
    const b = Buffer.from(expected);
    return a.length === b.length && timingSafeEqual(a, b);
  }
}
