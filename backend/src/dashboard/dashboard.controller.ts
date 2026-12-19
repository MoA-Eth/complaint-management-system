import { Controller, Get } from '@nestjs/common';
import { ApiCookieAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { SESSION_COOKIE } from '../auth/session-token.js';
import { DashboardService, type DashboardSummary } from './dashboard.service.js';

@ApiTags('Staff: dashboard')
@ApiCookieAuth(SESSION_COOKIE)
@Controller('staff/dashboard')
export class DashboardController {
  constructor(private readonly dashboard: DashboardService) {}

  @Get()
  @ApiOperation({ summary: 'Complaint counts by status, channel, category, region and day' })
  summary(): Promise<DashboardSummary> {
    return this.dashboard.summary();
  }
}
