import { Controller, Get, Header, Query, Res, StreamableFile } from '@nestjs/common';
import type { Response } from 'express';
import { ApiCookieAuth, ApiOperation, ApiProduces, ApiTags } from '@nestjs/swagger';
import { CurrentStaff, RequirePermission, type StaffPrincipal } from '../auth/auth.decorators.js';
import { SESSION_COOKIE } from '../auth/session-token.js';
import { AuditService } from '../audit/audit.service.js';
import { ReqMeta, type RequestMeta } from '../common/request-meta.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { ReportPeriodDto } from './report-period.dto.js';
import { ReportsService, type ReportSummary } from './reports.service.js';

const XLSX = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';

@ApiTags('Staff: reports')
@ApiCookieAuth(SESSION_COOKIE)
@RequirePermission('VIEW_REPORTS')
@Controller('staff/reports')
export class ReportsController {
  constructor(
    private readonly reports: ReportsService,
    private readonly audit: AuditService,
    private readonly prisma: PrismaService,
  ) {}

  @Get('summary')
  @ApiOperation({ summary: 'Counts for a period, and the cases behind them (basic facts only)' })
  summary(
    @Query() query: ReportPeriodDto,
    @CurrentStaff() staff: StaffPrincipal,
  ): Promise<ReportSummary> {
    return this.reports.summary(query, staff);
  }

  @Get('summary.csv')
  @ApiOperation({ summary: 'The case list as a CSV download. Each download is audited.' })
  @ApiProduces('text/csv')
  @Header('Content-Type', 'text/csv; charset=utf-8')
  @Header('Cache-Control', 'no-store')
  async csv(
    @Query() query: ReportPeriodDto,
    @CurrentStaff() staff: StaffPrincipal,
    @ReqMeta() meta: RequestMeta,
    @Res({ passthrough: true }) res: Response,
  ): Promise<string> {
    const report = await this.download(query, staff, meta, res, 'csv');
    return ReportsService.toCsv(report);
  }

  @Get('summary.xlsx')
  @ApiOperation({ summary: 'The report as an Excel workbook. Each download is audited.' })
  @ApiProduces(XLSX)
  @Header('Content-Type', XLSX)
  @Header('Cache-Control', 'no-store')
  async xlsx(
    @Query() query: ReportPeriodDto,
    @CurrentStaff() staff: StaffPrincipal,
    @ReqMeta() meta: RequestMeta,
    @Res({ passthrough: true }) res: Response,
  ): Promise<StreamableFile> {
    const report = await this.download(query, staff, meta, res, 'xlsx');
    return new StreamableFile(ReportsService.toXlsx(report));
  }

  @Get('summary.pdf')
  @ApiOperation({ summary: 'The report as a PDF. Each download is audited.' })
  @ApiProduces('application/pdf')
  @Header('Content-Type', 'application/pdf')
  @Header('Cache-Control', 'no-store')
  async pdf(
    @Query() query: ReportPeriodDto,
    @CurrentStaff() staff: StaffPrincipal,
    @ReqMeta() meta: RequestMeta,
    @Res({ passthrough: true }) res: Response,
  ): Promise<StreamableFile> {
    const report = await this.download(query, staff, meta, res, 'pdf');
    return new StreamableFile(ReportsService.toPdf(report));
  }

  /** The report for a download, recorded in the audit log, with the file name set. */
  private async download(
    query: ReportPeriodDto,
    staff: StaffPrincipal,
    meta: RequestMeta,
    res: Response,
    format: 'csv' | 'xlsx' | 'pdf',
  ): Promise<ReportSummary> {
    const report = await this.reports.summary(query, staff);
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
        format,
      },
      meta,
    });
    // Both dates passed validation as YYYY-MM-DD, so the name needs no escaping.
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="complaints-summary-${query.from}-to-${query.to}.${format}"`,
    );
    return report;
  }
}
