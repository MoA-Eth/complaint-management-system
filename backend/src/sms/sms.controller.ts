import { Controller, Get } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { ApiCookieAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Roles } from '../auth/auth.decorators.js';
import { SESSION_COOKIE } from '../auth/session-token.js';
import type { Env } from '../config/env.js';
import { SmppLink, type SmsLinkProblem } from './smpp-link.service.js';
import { SmsService, type SmsPeriod } from './sms.service.js';

export interface SmsStatus {
  /** The SMS centre settings and short code are all set on the server. */
  enabled: boolean;
  shortCode: string | null;
  /** When the current connection was made; null while not connected. */
  connectedSince: string | null;
  /** Why the last connection attempt failed, while not connected. */
  problem: { kind: SmsLinkProblem; at: string } | null;
  /** The last day and the last week. */
  periods: SmsPeriod[];
}

@ApiTags('Settings: SMS')
@ApiCookieAuth(SESSION_COOKIE)
@Controller('staff/sms')
export class SmsController {
  constructor(
    private readonly link: SmppLink,
    private readonly sms: SmsService,
    private readonly config: ConfigService<Env, true>,
  ) {}

  @Get('status')
  @Roles('ADMIN')
  @ApiOperation({ summary: 'Whether SMS is connected, and message counts (no numbers or text)' })
  async status(): Promise<SmsStatus> {
    const { boundAt, problem } = this.link.state;
    return {
      enabled: this.link.enabled,
      shortCode: this.config.get('SMS_SHORT_CODE', { infer: true }) ?? null,
      connectedSince: boundAt?.toISOString() ?? null,
      problem: boundAt || !problem ? null : { kind: problem.kind, at: problem.at.toISOString() },
      periods: await this.sms.periods(),
    };
  }
}
