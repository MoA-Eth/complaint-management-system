import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Post,
  UploadedFiles,
  UseInterceptors,
} from '@nestjs/common';
import { FilesInterceptor } from '@nestjs/platform-express';
import {
  ApiBadRequestResponse,
  ApiBody,
  ApiConsumes,
  ApiCreatedResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiPayloadTooLargeResponse,
  ApiTags,
  ApiTooManyRequestsResponse,
} from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { Public } from '../auth/auth.decorators.js';
import { JsonPart } from '../common/json-part.js';
import { ReqMeta, type RequestMeta } from '../common/request-meta.js';
import { ComplaintsService, type UploadedEvidence } from './complaints.service.js';
import type { PublicComplaintStatus, SubmittedComplaint } from './dto/complaint-views.js';
import { ReplyComplaintDto } from './dto/reply-complaint.dto.js';
import { SubmitComplaintDto } from './dto/submit-complaint.dto.js';
import { AppealDto } from './dto/appeal.dto.js';
import { GiveFeedbackDto } from './dto/feedback.dto.js';
import { TrackComplaintDto } from './dto/track-complaint.dto.js';
import { MAX_EVIDENCE_FILE_BYTES, MAX_EVIDENCE_FILES } from './evidence-files.js';
import { EvidencePolicy, type UploadLimits } from './evidence-policy.js';

@ApiTags('Public portal')
@Public()
@Controller('public/complaints')
export class PublicComplaintsController {
  constructor(
    private readonly complaints: ComplaintsService,
    private readonly evidencePolicy: EvidencePolicy,
  ) {}

  @Get('upload-limits')
  @ApiOperation({ summary: 'How many files of which types and size can be attached' })
  uploadLimits(): UploadLimits {
    return this.evidencePolicy.limits;
  }

  // Generous enough for a shared office or internet café connection, low enough to stop floods.
  @Post()
  @Throttle({ default: { limit: 10, ttl: 10 * 60_000 } })
  @UseInterceptors(
    FilesInterceptor('files', MAX_EVIDENCE_FILES, {
      // Held in memory, checked against the configured limits, then written to private storage.
      limits: {
        fileSize: MAX_EVIDENCE_FILE_BYTES,
        files: MAX_EVIDENCE_FILES,
        fields: 1,
        // The answers as JSON. Room for a very long description (an Amharic letter is 3 bytes).
        fieldSize: 1024 * 1024,
      },
      defParamCharset: 'utf8',
    }),
  )
  @ApiOperation({ summary: 'Submit a complaint (web channel), with optional evidence files' })
  @ApiConsumes('multipart/form-data')
  @ApiBody({
    schema: {
      type: 'object',
      required: ['report'],
      properties: {
        report: { type: 'string', description: 'The answers as JSON (SubmitComplaintDto)' },
        files: {
          type: 'array',
          items: { type: 'string', format: 'binary' },
          description: 'Up to 5 PDF, JPG, PNG or Word (.docx) files, 10 MB each',
        },
      },
    },
  })
  @ApiCreatedResponse({ description: 'Reference number and the one-time tracking code' })
  @ApiBadRequestResponse({ description: 'Field-by-field validation errors in `errors`' })
  @ApiPayloadTooLargeResponse({ description: 'A file is larger than 10 MB' })
  @ApiTooManyRequestsResponse({ description: 'Too many submissions from this address' })
  submit(
    @JsonPart('report') dto: SubmitComplaintDto,
    @UploadedFiles() files: UploadedEvidence[] | undefined,
    @ReqMeta() meta: RequestMeta,
  ): Promise<SubmittedComplaint> {
    return this.complaints.submitWeb(dto, files ?? [], meta);
  }

  @Post('track')
  @HttpCode(HttpStatus.OK)
  @Throttle({ default: { limit: 20, ttl: 60_000 } })
  @ApiOperation({
    summary: 'Check the status of a complaint with its tracking code',
  })
  @ApiOkResponse({ description: 'The public view of the complaint' })
  @ApiNotFoundResponse({ description: 'No complaint matches that reference number and code' })
  @ApiTooManyRequestsResponse({ description: 'Too many attempts; see `retryAt`' })
  track(
    @Body() dto: TrackComplaintDto,
    @ReqMeta() meta: RequestMeta,
  ): Promise<PublicComplaintStatus> {
    return this.complaints.track(dto, meta);
  }

  /** The complainant rates how their complaint was handled, once it is resolved (US-045). */
  @Post('feedback')
  @HttpCode(HttpStatus.OK)
  @Throttle({ default: { limit: 10, ttl: 10 * 60_000 } })
  @ApiOperation({ summary: 'Rate how a resolved complaint was handled, from 1 to 5' })
  @ApiOkResponse({ description: 'The public view of the complaint, with the rating' })
  @ApiNotFoundResponse({ description: 'No complaint matches that reference number and code' })
  feedback(
    @Body() dto: GiveFeedbackDto,
    @ReqMeta() meta: RequestMeta,
  ): Promise<PublicComplaintStatus> {
    return this.complaints.giveFeedback(dto, meta);
  }

  /** The complainant disagrees with the outcome and asks for it to be looked at again. */
  @Post('appeal')
  @HttpCode(HttpStatus.OK)
  @Throttle({ default: { limit: 10, ttl: 10 * 60_000 } })
  @ApiOperation({ summary: 'Appeal the outcome, once, within 30 days of it' })
  @ApiOkResponse({ description: 'The public view of the complaint, now under appeal' })
  @ApiNotFoundResponse({ description: 'No complaint matches that tracking code' })
  appeal(@Body() dto: AppealDto, @ReqMeta() meta: RequestMeta): Promise<PublicComplaintStatus> {
    return this.complaints.appeal(dto, meta);
  }

  /** The complainant answers our request for information, from the tracking page. */
  @Post('reply')
  @HttpCode(HttpStatus.OK)
  @Throttle({ default: { limit: 10, ttl: 10 * 60_000 } })
  @UseInterceptors(
    FilesInterceptor('files', MAX_EVIDENCE_FILES, {
      limits: {
        fileSize: MAX_EVIDENCE_FILE_BYTES,
        files: MAX_EVIDENCE_FILES,
        fields: 1,
        // The answers as JSON. Room for a very long description (an Amharic letter is 3 bytes).
        fieldSize: 1024 * 1024,
      },
      defParamCharset: 'utf8',
    }),
  )
  @ApiOperation({ summary: 'Answer a request for information, with optional files' })
  @ApiConsumes('multipart/form-data')
  @ApiBody({
    schema: {
      type: 'object',
      required: ['reply'],
      properties: {
        reply: {
          type: 'string',
          description: 'JSON: trackingCode and message (ReplyComplaintDto)',
        },
        files: { type: 'array', items: { type: 'string', format: 'binary' } },
      },
    },
  })
  @ApiOkResponse({ description: 'The public view of the complaint after the answer' })
  @ApiNotFoundResponse({ description: 'No complaint matches that reference number and code' })
  reply(
    @JsonPart('reply') dto: ReplyComplaintDto,
    @UploadedFiles() files: UploadedEvidence[] | undefined,
    @ReqMeta() meta: RequestMeta,
  ): Promise<PublicComplaintStatus> {
    return this.complaints.reply(dto, files ?? [], meta);
  }
}
