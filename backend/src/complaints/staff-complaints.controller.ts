import { Controller, Get, Param, ParseUUIDPipe, Query } from '@nestjs/common';
import { ApiCookieAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { CurrentStaff, type StaffPrincipal } from '../auth/auth.decorators.js';
import { SESSION_COOKIE } from '../auth/session-token.js';
import { ReqMeta, type RequestMeta } from '../common/request-meta.js';
import { ListComplaintsDto } from './dto/list-complaints.dto.js';
import type {
  Page,
  StaffComplaintDetail,
  StaffComplaintListItem,
} from './dto/staff-complaint-views.js';
import { StaffComplaintsService } from './staff-complaints.service.js';

/** Officers and administrators. */
@ApiTags('Staff: complaints')
@ApiCookieAuth(SESSION_COOKIE)
@Controller('staff/complaints')
export class StaffComplaintsController {
  constructor(private readonly complaints: StaffComplaintsService) {}

  @Get()
  @ApiOperation({ summary: 'Search and filter complaints, newest first' })
  list(@Query() query: ListComplaintsDto): Promise<Page<StaffComplaintListItem>> {
    return this.complaints.list(query);
  }

  @Get(':id')
  @ApiOperation({ summary: 'One complaint with its history (each view is audited)' })
  detail(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentStaff() actor: StaffPrincipal,
    @ReqMeta() meta: RequestMeta,
  ): Promise<StaffComplaintDetail> {
    return this.complaints.detail(id, actor, meta);
  }
}
