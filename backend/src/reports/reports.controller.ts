import { Controller, Get, Header, Query, Res } from '@nestjs/common';
import type { Response } from 'express';
import { ApiCookieAuth, ApiOperation, ApiProduces, ApiTags } from '@nestjs/swagger';
import { CurrentStaff, Roles, type StaffPrincipal } from '../auth/auth.decorators.js';
import { DASHBOARD_ROLES } from '../auth/permissions.js';
import { SESSION_COOKIE } from '../auth/session-token.js';
import { AuditService } from '../audit/audit.service.js';
import { ReqMeta, type RequestMeta } from '../common/request-meta.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { ReportPeriodDto } from './report-period.dto.js';
import { ReportsService, type ReportSummary } from './reports.service.js';

@ApiTags('Staff: reports')
@ApiCookieAuth(SESSION_COOKIE)
@Roles(...DASHBOARD_ROLES)
@Controller('staff/reports')
export class ReportsController {
  constructor(
    private readonly reports: ReportsService,
    private readonly audit: AuditService,
    private readonly prisma: PrismaService,
  ) {}

  @Get('summary')
  @ApiOperation({ summary: 'Complaint counts for a period' })
  summary(@Query() query: ReportPeriodDto): Promise<ReportSummary> {
    return this.reports.summary(query);
  }

  @Get('summary.csv')
  @ApiOperation({ summary: 'The same counts as a CSV download. Each download is audited.' })
  @ApiProduces('text/csv')
  @Header('Content-Type', 'text/csv; charset=utf-8')
  @Header('Cache-Control', 'no-store')
  async csv(
    @Query() query: ReportPeriodDto,
    @CurrentStaff() staff: StaffPrincipal,
    @ReqMeta() meta: RequestMeta,
    @Res({ passthrough: true }) res: Response,
  ): Promise<string> {
    const report = await this.reports.summary(query);
    await this.audit.record(this.prisma, {
      actorType: 'STAFF',
      actorId: staff.id,
      action: 'report.downloaded',
      entityType: 'report',
      entityId: 'summary',
      after: {
        from: query.from,
        to: query.to,
        filters: Object.fromEntries(report.filters.map((f) => [f.key, f.value])),
        format: 'csv',
      },
      meta,
    });
    // Both dates passed validation as YYYY-MM-DD, so the name needs no escaping.
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="complaints-summary-${query.from}-to-${query.to}.csv"`,
    );
    return ReportsService.toCsv(report);
  }
}
