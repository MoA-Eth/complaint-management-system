import { Controller, Get, Query } from '@nestjs/common';
import { ApiCookieAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Roles } from '../auth/auth.decorators.js';
import { DASHBOARD_ROLES } from '../auth/permissions.js';
import { SESSION_COOKIE } from '../auth/session-token.js';
import { DashboardQueryDto } from './dashboard-query.dto.js';
import { DashboardService, type DashboardSummary } from './dashboard.service.js';

@ApiTags('Staff: dashboard')
@ApiCookieAuth(SESSION_COOKIE)
@Roles(...DASHBOARD_ROLES)
@Controller('staff/dashboard')
export class DashboardController {
  constructor(private readonly dashboard: DashboardService) {}

  @Get()
  @ApiOperation({ summary: 'Complaint counts by status, channel, category, region and day' })
  summary(@Query() query: DashboardQueryDto): Promise<DashboardSummary> {
    return this.dashboard.summary(query);
  }
}
