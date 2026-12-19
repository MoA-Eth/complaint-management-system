import {
  Controller,
  Get,
  Header,
  Param,
  ParseUUIDPipe,
  Query,
  StreamableFile,
} from '@nestjs/common';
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

  @Get(':id/attachments/:attachmentId')
  @Header('X-Content-Type-Options', 'nosniff')
  @Header('Cache-Control', 'no-store')
  @ApiOperation({ summary: 'Download an evidence file (each download is audited)' })
  async attachment(
    @Param('id', ParseUUIDPipe) id: string,
    @Param('attachmentId', ParseUUIDPipe) attachmentId: string,
    @CurrentStaff() actor: StaffPrincipal,
    @ReqMeta() meta: RequestMeta,
  ): Promise<StreamableFile> {
    const file = await this.complaints.attachment(id, attachmentId, actor, meta);
    return new StreamableFile(file.stream, {
      type: file.mediaType,
      length: file.sizeBytes,
      // Always a download, never shown inline in the staff app's origin.
      disposition: attachmentDisposition(file.name),
    });
  }
}

/** A Content-Disposition header that keeps non-Latin (e.g. Amharic) file names intact. */
export function attachmentDisposition(name: string): string {
  const fallback = name.replace(/[^\x20-\x7e]/g, '_').replace(/["\\]/g, '_');
  const encoded = encodeURIComponent(name).replace(
    /['()*]/g,
    (c) => `%${c.charCodeAt(0).toString(16).toUpperCase()}`,
  );
  return `attachment; filename="${fallback}"; filename*=UTF-8''${encoded}`;
}
