import { ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsEnum, IsOptional, IsString, IsUUID, MaxLength } from 'class-validator';
import { ComplaintChannel, ComplaintStatus } from '../../../generated/prisma/index.js';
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
}
