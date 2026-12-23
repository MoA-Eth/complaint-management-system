import { Public } from '../auth/auth.decorators.js';
import { Controller, Get, Logger, Query, Req, Res } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { Request, Response } from 'express';
import { timingSafeEqual } from 'node:crypto';
import type { Env } from '../config/env.js';
import { KannelGateway } from './kannel-gateway.service.js';
import { kannelText, needsUnicode } from './kannel-text.js';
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
    private readonly kannel: KannelGateway,
  ) {}

  @Public()
  @Get('incoming')
  async incoming(
    @Query('token') token: string | undefined,
    @Query('from') from: string | undefined,
    @Query('coding') coding: string | undefined,
    @Query('charset') charset: string | undefined,
    @Req() request: Request,
    @Res() response: Response,
  ): Promise<void> {
    const expected = this.config.get('KANNEL_CALLBACK_TOKEN', { infer: true });
    if (!expected || !token || !this.sameSecret(token, expected)) {
      response.status(401).type('text/plain').send('Unauthorized');
      return;
    }
    const text = kannelText(request.originalUrl, coding, charset);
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

    if (!reply) {
      response.status(200).type('text/plain; charset=utf-8').send('');
      return;
    }
    await this.sms.recordReply([], toParts(reply).length);

    // Kannel sends a callback reply in Unicode bytes but labels it as plain text, so Amharic arrives
    // scrambled ("?T?I?P"). Its sendsms interface labels Unicode correctly: send those replies
    // there and answer the callback with nothing (Kannel needs omit-empty = true for that).
    if (needsUnicode(reply) && this.kannel.enabled) {
      const sent = await this.kannel.send(from, reply);
      if (!sent) this.logger.warn('Could not send a Unicode SMS reply through Kannel sendsms');
      response.status(200).type('text/plain; charset=utf-8').send('');
      return;
    }
    // Plain-text replies: Kannel sends this response body back to the sender as the SMS.
    response.status(200).type('text/plain; charset=utf-8').send(reply);
  }

  private sameSecret(received: string, expected: string): boolean {
    const a = Buffer.from(received);
    const b = Buffer.from(expected);
    return a.length === b.length && timingSafeEqual(a, b);
  }
}
