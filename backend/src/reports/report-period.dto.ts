import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsDateString, IsEnum, IsOptional, IsUUID } from 'class-validator';
import {
  ComplaintChannel,
  ComplaintStatus,
  Priority,
  ReportKind,
} from '../../generated/prisma/index.js';
import { trimOrUndefined } from '../common/paging.js';

/** The period a report covers, and optional filters (US-055). */
export class ReportPeriodDto {
  @ApiProperty({ description: 'First day (YYYY-MM-DD, Addis Ababa time)', example: '2026-12-01' })
  @Transform(trimOrUndefined)
  @IsDateString({ strict: true })
  from!: string;

  @ApiProperty({ description: 'Last day, included (YYYY-MM-DD)', example: '2026-12-31' })
  @Transform(trimOrUndefined)
  @IsDateString({ strict: true })
  to!: string;

  @ApiPropertyOptional({ description: 'Complaints that include this complaint category' })
  @IsOptional()
  @Transform(trimOrUndefined)
  @IsUUID()
  tipTypeId?: string;

  @ApiPropertyOptional({ description: 'Complaints about this department (work unit)' })
  @IsOptional()
  @Transform(trimOrUndefined)
  @IsUUID()
  workUnitId?: string;

  @ApiPropertyOptional({ enum: ComplaintStatus })
  @IsOptional()
  @Transform(trimOrUndefined)
  @IsEnum(ComplaintStatus)
  status?: ComplaintStatus;

  @ApiPropertyOptional({ enum: Priority })
  @IsOptional()
  @Transform(trimOrUndefined)
  @IsEnum(Priority)
  priority?: Priority;

  @ApiPropertyOptional({ description: 'Complaints assigned to this team lead or case officer' })
  @IsOptional()
  @Transform(trimOrUndefined)
  @IsUUID()
  assigneeId?: string;

  @ApiPropertyOptional({ enum: ComplaintChannel })
  @IsOptional()
  @Transform(trimOrUndefined)
  @IsEnum(ComplaintChannel)
  channel?: ComplaintChannel;

  @ApiPropertyOptional({ enum: ReportKind, description: 'Only complaints, or only tips' })
  @IsOptional()
  @Transform(trimOrUndefined)
  @IsEnum(ReportKind)
  kind?: ReportKind;
}

/** The optional filters, in the order they are listed in a download. */
export const REPORT_FILTERS = [
  'kind',
  'tipTypeId',
  'workUnitId',
  'status',
  'priority',
  'assigneeId',
  'channel',
] as const satisfies readonly (keyof ReportPeriodDto)[];
