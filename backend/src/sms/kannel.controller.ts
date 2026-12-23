import { Public } from '../auth/auth.decorators.js';
import { Controller, Get, Logger, Query, Req, Res } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { Request, Response } from 'express';
import { timingSafeEqual } from 'node:crypto';
import type { Env } from '../config/env.js';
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

    if (reply) {
      // Kannel uses this plain-text HTTP response as the SMS reply to the original sender.
      // It then sends the reply over its existing SMPP connection.
      await this.sms.recordReply([], toParts(reply).length);
    }
    if (reply && needsUnicode(reply)) {
      // Unicode replies go as UTF-16BE, already the UCS-2 Kannel sends: given UTF-8 with
      // X-Kannel-Coding 2, Kannel converted the text twice and phones showed "?T?I?P".
      response
        .status(200)
        .setHeader('X-Kannel-Coding', '2')
        .type('text/plain; charset=UTF-16BE')
        .send(Buffer.from(reply, 'utf16le').swap16());
      return;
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
