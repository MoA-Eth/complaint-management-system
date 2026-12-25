import {
  Body,
  Controller,
  Get,
  Header,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Post,
  Query,
  StreamableFile,
  UploadedFiles,
  UseInterceptors,
} from '@nestjs/common';
import { FilesInterceptor } from '@nestjs/platform-express';
import { ApiConsumes, ApiCookieAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import {
  CurrentStaff,
  RequirePermission,
  Roles,
  type StaffPrincipal,
} from '../auth/auth.decorators.js';
import { CASE_MANAGERS, CASE_READERS } from '../auth/permissions.js';
import { SESSION_COOKIE } from '../auth/session-token.js';
import { ReqMeta, type RequestMeta } from '../common/request-meta.js';
import {
  AddNoteDto,
  CaseActionDto,
  DecisionRecommendationDto,
  GiveOpinionDto,
  SetPriorityDto,
} from './dto/case-action.dto.js';
import type { UploadedEvidence } from './complaints.service.js';
import { ListComplaintsDto } from './dto/list-complaints.dto.js';
import { DecisionResponseDto } from './dto/decision-response.dto.js';
import { MAX_EVIDENCE_FILE_BYTES, MAX_EVIDENCE_FILES } from './evidence-files.js';
import type {
  Page,
  StaffComplaintDetail,
  StaffComplaintListItem,
  StaffPersonRef,
  CommitteeCandidate,
} from './dto/staff-complaint-views.js';
import { StaffComplaintsService } from './staff-complaints.service.js';

/** Everyone who works on or reviews cases; each sees only the cases their role allows. */
@ApiTags('Staff: complaints')
@Roles(...CASE_READERS)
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

  // Before ':id', so "assignees" is not read as a complaint id.
  @Get('assignees')
  @ApiOperation({ summary: 'Active case officers a case can be assigned to' })
  assignees(): Promise<StaffPersonRef[]> {
    return this.complaints.assignees();
  }

  @Get('committee-candidates')
  @ApiOperation({ summary: 'Active case officers and auditors who can sit on a case committee' })
  committeeCandidates(): Promise<CommitteeCandidate[]> {
    return this.complaints.committeeCandidates();
  }

  @Post('decision-responses')
  @HttpCode(HttpStatus.OK)
  @RequirePermission('RECORD_PAPER_DECISION')
  @ApiOperation({ summary: 'Record the signed paper decision and close the assigned case' })
  recordDecisionResponse(
    @Body() dto: DecisionResponseDto,
    @CurrentStaff() actor: StaffPrincipal,
    @ReqMeta() meta: RequestMeta,
  ): Promise<{ status: string }> {
    return this.complaints.recordDecisionResponse(dto, actor, meta);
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

  @Post(':id/actions')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Take a workflow step: register (classify), assign, propose, approve, close...',
  })
  act(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: CaseActionDto,
    @CurrentStaff() actor: StaffPrincipal,
    @ReqMeta() meta: RequestMeta,
  ): Promise<{ status: string }> {
    return this.complaints.act(id, dto, actor, meta);
  }

  @Post(':id/priority')
  @HttpCode(HttpStatus.OK)
  @Roles(...CASE_MANAGERS)
  @ApiOperation({ summary: 'Change the priority of an open case; the target date follows' })
  setPriority(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: SetPriorityDto,
    @CurrentStaff() actor: StaffPrincipal,
    @ReqMeta() meta: RequestMeta,
  ): Promise<{ priority: string; dueAt: string | null }> {
    return this.complaints.setPriority(id, dto.priority, actor, meta);
  }

  @Post(':id/tracking-code')
  @HttpCode(HttpStatus.OK)
  @Roles(...CASE_MANAGERS)
  @ApiOperation({
    summary: 'Give the complainant a new tracking code; the old one stops working',
  })
  reissueTrackingCode(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentStaff() actor: StaffPrincipal,
    @ReqMeta() meta: RequestMeta,
  ): Promise<{ referenceNumber: string; trackingCode: string }> {
    return this.complaints.reissueTrackingCode(id, actor, meta);
  }

  @Post(':id/notes')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Add an internal note (never shown to the complainant)' })
  addNote(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: AddNoteDto,
    @CurrentStaff() actor: StaffPrincipal,
    @ReqMeta() meta: RequestMeta,
  ): Promise<void> {
    return this.complaints.addNote(id, dto.body, actor, meta);
  }

  @Post(':id/recommendation')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Save the assigned investigator’s internal decision recommendation' })
  saveRecommendation(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: DecisionRecommendationDto,
    @CurrentStaff() actor: StaffPrincipal,
    @ReqMeta() meta: RequestMeta,
  ): Promise<void> {
    return this.complaints.saveRecommendation(id, dto.recommendation, actor, meta);
  }

  @Post(':id/opinion')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({
    summary: "The committee chairman's opinion on the case (agree, with conditions, or not)",
  })
  giveOpinion(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: GiveOpinionDto,
    @CurrentStaff() actor: StaffPrincipal,
    @ReqMeta() meta: RequestMeta,
  ): Promise<void> {
    return this.complaints.giveOpinion(id, dto, actor, meta);
  }

  @Post(':id/attachments')
  @HttpCode(HttpStatus.NO_CONTENT)
  @UseInterceptors(
    FilesInterceptor('files', MAX_EVIDENCE_FILES, {
      limits: { fileSize: MAX_EVIDENCE_FILE_BYTES, files: MAX_EVIDENCE_FILES, fields: 1 },
    }),
  )
  @ApiConsumes('multipart/form-data')
  @ApiOperation({ summary: 'Add investigation files to a case (audited)' })
  addFiles(
    @Param('id', ParseUUIDPipe) id: string,
    @UploadedFiles() files: UploadedEvidence[] | undefined,
    @Body('labels') labels: string | undefined,
    @CurrentStaff() actor: StaffPrincipal,
    @ReqMeta() meta: RequestMeta,
  ): Promise<void> {
    return this.complaints.addFiles(id, files ?? [], labels, actor, meta);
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
