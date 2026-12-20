import { ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsEnum, IsIn, IsOptional, IsString, IsUUID, MaxLength } from 'class-validator';
import { ComplaintChannel, ComplaintStatus, Priority } from '../../../generated/prisma/index.js';
import { PageQueryDto, trimOrUndefined } from '../../common/paging.js';

export class ListComplaintsDto extends PageQueryDto {
  @ApiPropertyOptional({
    description: 'Reference number (or part of it), or words in the description or suspect names',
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

  @ApiPropertyOptional({ enum: ['overdue'], description: 'Only cases past their target date' })
  @IsOptional()
  @Transform(trimOrUndefined)
  @IsIn(['overdue'])
  due?: 'overdue';
}
