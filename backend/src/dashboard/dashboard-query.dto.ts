import { ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsDateString, IsEnum, IsOptional, IsUUID } from 'class-validator';
import { ComplaintChannel, ReportKind } from '../../generated/prisma/index.js';
import { trimOrUndefined } from '../common/paging.js';

/** Narrows every figure on the dashboard. All optional; none means all complaints. */
export class DashboardQueryDto {
  @ApiPropertyOptional({ description: 'Received on or after (YYYY-MM-DD, Addis Ababa time)' })
  @IsOptional()
  @Transform(trimOrUndefined)
  @IsDateString({ strict: true })
  from?: string;

  @ApiPropertyOptional({ description: 'Received on or before (YYYY-MM-DD, included)' })
  @IsOptional()
  @Transform(trimOrUndefined)
  @IsDateString({ strict: true })
  to?: string;

  @ApiPropertyOptional({ description: 'Complaints about this work unit' })
  @IsOptional()
  @Transform(trimOrUndefined)
  @IsUUID()
  workUnitId?: string;

  @ApiPropertyOptional({ description: 'Complaints that include this complaint category' })
  @IsOptional()
  @Transform(trimOrUndefined)
  @IsUUID()
  tipTypeId?: string;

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
