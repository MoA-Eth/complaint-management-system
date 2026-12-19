import { Body, Controller, HttpCode, HttpStatus, Post } from '@nestjs/common';
import {
  ApiBadRequestResponse,
  ApiCreatedResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
  ApiTooManyRequestsResponse,
} from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { Public } from '../auth/auth.decorators.js';
import { ReqMeta, type RequestMeta } from '../common/request-meta.js';
import { ComplaintsService } from './complaints.service.js';
import type { PublicComplaintStatus, SubmittedComplaint } from './dto/complaint-views.js';
import { SubmitComplaintDto } from './dto/submit-complaint.dto.js';
import { TrackComplaintDto } from './dto/track-complaint.dto.js';

@ApiTags('Public portal')
@Public()
@Controller('public/complaints')
export class PublicComplaintsController {
  constructor(private readonly complaints: ComplaintsService) {}

  // Generous enough for a shared office or internet café connection, low enough to stop floods.
  @Post()
  @Throttle({ default: { limit: 10, ttl: 10 * 60_000 } })
  @ApiOperation({ summary: 'Submit a complaint (web channel)' })
  @ApiCreatedResponse({ description: 'Reference number and the one-time tracking code' })
  @ApiBadRequestResponse({ description: 'Field-by-field validation errors in `errors`' })
  @ApiTooManyRequestsResponse({ description: 'Too many submissions from this address' })
  submit(
    @Body() dto: SubmitComplaintDto,
    @ReqMeta() meta: RequestMeta,
  ): Promise<SubmittedComplaint> {
    return this.complaints.submitWeb(dto, meta);
  }

  @Post('track')
  @HttpCode(HttpStatus.OK)
  @Throttle({ default: { limit: 20, ttl: 60_000 } })
  @ApiOperation({
    summary: 'Check the status of a complaint with its reference number and tracking code',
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
}
