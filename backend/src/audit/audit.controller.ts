import { Controller, Get, Query } from '@nestjs/common';
import { ApiCookieAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { RequirePermission } from '../auth/auth.decorators.js';
import { SESSION_COOKIE } from '../auth/session-token.js';
import { AuditQueryService, type AuditPage } from './audit-query.service.js';
import { ListAuditDto } from './dto/list-audit.dto.js';

@ApiTags('Audit log')
@ApiCookieAuth(SESSION_COOKIE)
@RequirePermission('VIEW_AUDIT_LOG')
@Controller('staff/audit')
export class AuditController {
  constructor(private readonly audit: AuditQueryService) {}

  @Get()
  @ApiOperation({ summary: 'Audit trail, newest first, with filters and cursor paging' })
  list(@Query() query: ListAuditDto): Promise<AuditPage> {
    return this.audit.list(query);
  }
}
