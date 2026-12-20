import {
  Controller,
  Get,
  Header,
  Param,
  ParseUUIDPipe,
  Post,
  Body,
  Query,
  StreamableFile,
  UploadedFiles,
  UseInterceptors,
} from '@nestjs/common';
import { FilesInterceptor } from '@nestjs/platform-express';
import { ApiConsumes, ApiCookieAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { CurrentStaff, Roles, type StaffPrincipal } from '../auth/auth.decorators.js';
import { SESSION_COOKIE } from '../auth/session-token.js';
import { ReqMeta, type RequestMeta } from '../common/request-meta.js';
import { ListComplaintsDto } from './dto/list-complaints.dto.js';
import { AddInternalNoteDto } from './dto/add-internal-note.dto.js';
import { AssignComplaintDto } from './dto/assign-complaint.dto.js';
import { CreateComplaintCommitteeDto } from './dto/create-complaint-committee.dto.js';
import { ReferComplaintDto } from './dto/refer-complaint.dto.js';
import { CommitteeDecisionDto } from './dto/committee-decision.dto.js';
import { MAX_EVIDENCE_FILE_BYTES, MAX_EVIDENCE_FILES } from './evidence-files.js';
import type { UploadedEvidence } from './complaints.service.js';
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
  list(
    @Query() query: ListComplaintsDto,
    @CurrentStaff() actor: StaffPrincipal,
  ): Promise<Page<StaffComplaintListItem>> {
    return this.complaints.list(query, actor);
  }

  @Get('assignable-users')
  @Roles('OFFICER')
  @ApiOperation({ summary: 'Active staff users available for complaint assignment' })
  assignableUsers() {
    return this.complaints.assignableUsers();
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

  @Post(':id/refer')
  @Roles('OFFICER')
  @ApiOperation({ summary: 'Refer a complaint to another office or authority' })
  refer(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: ReferComplaintDto,
    @CurrentStaff() actor: StaffPrincipal,
    @ReqMeta() meta: RequestMeta,
  ) {
    return this.complaints.refer(id, dto, actor, meta);
  }

  @Post(':id/committee')
  @Roles('OFFICER')
  @ApiOperation({ summary: 'Form an investigation committee and elect its chair' })
  createCommittee(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: CreateComplaintCommitteeDto,
    @CurrentStaff() actor: StaffPrincipal,
    @ReqMeta() meta: RequestMeta,
  ) {
    return this.complaints.createCommittee(id, dto, actor, meta);
  }

  @Post(':id/committee/decision')
  @Roles('COMMITTEE')
  @ApiOperation({ summary: 'Record the decision of the complaint committee by its chairman' })
  committeeDecision(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: CommitteeDecisionDto,
    @CurrentStaff() actor: StaffPrincipal,
    @ReqMeta() meta: RequestMeta,
  ) {
    return this.complaints.committeeDecision(id, dto, actor, meta);
  }

  @Post(':id/assign')
  @Roles('OFFICER')
  @ApiOperation({ summary: 'Assign a complaint to a staff investigator' })
  assign(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: AssignComplaintDto,
    @CurrentStaff() actor: StaffPrincipal,
    @ReqMeta() meta: RequestMeta,
  ) {
    return this.complaints.assign(id, dto, actor, meta);
  }

  @Post(':id/investigator-attachments')
  @UseInterceptors(
    FilesInterceptor('files', MAX_EVIDENCE_FILES, {
      limits: { fileSize: MAX_EVIDENCE_FILE_BYTES, files: MAX_EVIDENCE_FILES, fields: 1 },
    }),
  )
  @ApiOperation({ summary: 'Attach internal investigation evidence to a complaint' })
  @ApiConsumes('multipart/form-data')
  addInvestigatorAttachments(
    @Param('id', ParseUUIDPipe) id: string,
    @UploadedFiles() files: UploadedEvidence[] | undefined,
    @CurrentStaff() actor: StaffPrincipal,
    @ReqMeta() meta: RequestMeta,
  ) {
    return this.complaints.addInvestigatorAttachments(id, files ?? [], actor, meta);
  }

  @Get(':id/investigator-attachments/:attachmentId')
  @Header('X-Content-Type-Options', 'nosniff')
  @Header('Cache-Control', 'no-store')
  async investigatorAttachment(
    @Param('id', ParseUUIDPipe) id: string,
    @Param('attachmentId', ParseUUIDPipe) attachmentId: string,
    @CurrentStaff() actor: StaffPrincipal,
    @ReqMeta() meta: RequestMeta,
  ) {
    const file = await this.complaints.investigatorAttachment(id, attachmentId, actor, meta);
    return new StreamableFile(file.stream, {
      type: file.mediaType,
      length: file.sizeBytes,
      disposition: attachmentDisposition(file.name),
    });
  }

  @Post(':id/internal-notes')
  @ApiOperation({ summary: 'Record a shared internal investigation note' })
  addInternalNote(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: AddInternalNoteDto,
    @CurrentStaff() actor: StaffPrincipal,
    @ReqMeta() meta: RequestMeta,
  ) {
    return this.complaints.addInternalNote(id, dto, actor, meta);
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
