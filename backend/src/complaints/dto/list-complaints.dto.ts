import { ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import {
  IsDateString,
  IsEnum,
  IsIn,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
} from 'class-validator';
import {
  ComplaintChannel,
  ComplaintStatus,
  Priority,
  ReportKind,
} from '../../../generated/prisma/index.js';
import { PageQueryDto, trimOrUndefined } from '../../common/paging.js';

export class ListComplaintsDto extends PageQueryDto {
  @ApiPropertyOptional({
    description:
      'Reference number (or part of it), words in the description or suspect names, or the ' +
      "reporter's name, phone or email (not for roles that may not see who reported)",
  })
  @IsOptional()
  @Transform(trimOrUndefined)
  @IsString()
  @MaxLength(100)
  q?: string;

  @ApiPropertyOptional({ enum: ComplaintStatus })
  @IsOptional()
  @Transform(trimOrUndefined)
  @IsEnum(ComplaintStatus)
  status?: ComplaintStatus;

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

  @ApiPropertyOptional({ description: 'Reports that include this kind of wrongdoing' })
  @IsOptional()
  @Transform(trimOrUndefined)
  @IsUUID()
  tipTypeId?: string;

  @ApiPropertyOptional({ description: 'Reports about this work unit' })
  @IsOptional()
  @Transform(trimOrUndefined)
  @IsUUID()
  workUnitId?: string;

  @ApiPropertyOptional({ enum: ['me', 'none'], description: 'Assigned to me, or not assigned yet' })
  @IsOptional()
  @Transform(trimOrUndefined)
  @IsIn(['me', 'none'])
  assignee?: 'me' | 'none';

  @ApiPropertyOptional({ description: 'Cases this work unit is responsible for' })
  @IsOptional()
  @Transform(trimOrUndefined)
  @IsUUID()
  responsibleUnitId?: string;

  @ApiPropertyOptional({ enum: Priority })
  @IsOptional()
  @Transform(trimOrUndefined)
  @IsEnum(Priority)
  priority?: Priority;

  @ApiPropertyOptional({
    enum: ['overdue', 'soon', 'today'],
    description:
      'Only cases past their target date, due within the next 7 days, or due before midnight today',
  })
  @IsOptional()
  @Transform(trimOrUndefined)
  @IsIn(['overdue', 'soon', 'today'])
  due?: 'overdue' | 'soon' | 'today';

  @ApiPropertyOptional({
    enum: ['awaiting_info', 'appeal'],
    description: 'Only cases waiting for the complainant, or with an appeal not yet answered',
  })
  @IsOptional()
  @Transform(trimOrUndefined)
  @IsIn(['awaiting_info', 'appeal'])
  flag?: 'awaiting_info' | 'appeal';

  @ApiPropertyOptional({ description: 'Received on or after this day (YYYY-MM-DD, Addis Ababa)' })
  @IsOptional()
  @Transform(trimOrUndefined)
  @IsDateString({ strict: true }, { message: 'Enter a real date' })
  from?: string;

  @ApiPropertyOptional({ description: 'Received on or before this day (YYYY-MM-DD, Addis Ababa)' })
  @IsOptional()
  @Transform(trimOrUndefined)
  @IsDateString({ strict: true }, { message: 'Enter a real date' })
  to?: string;
}
