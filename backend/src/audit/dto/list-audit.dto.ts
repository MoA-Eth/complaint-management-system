import { ApiPropertyOptional } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import {
  IsDateString,
  IsEnum,
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  Max,
  MaxLength,
  Min,
} from 'class-validator';
import { AuditActorType } from '../../../generated/prisma/index.js';
import { MAX_PAGE_SIZE, PageQueryDto, trimOrUndefined } from '../../common/paging.js';

export class ListAuditDto extends PageQueryDto {
  @ApiPropertyOptional({
    description: "A complaint reference number, or part of a staff member's name or email",
  })
  @IsOptional()
  @Transform(trimOrUndefined)
  @IsString()
  @MaxLength(100)
  q?: string;

  @ApiPropertyOptional({ description: 'Exact action, or a prefix ending in "." (e.g. "auth.")' })
  @IsOptional()
  @Transform(trimOrUndefined)
  @Matches(/^[a-z_]+(\.[a-z_]*)*$/, { message: 'Use an action name like auth.login_failed' })
  @MaxLength(80)
  action?: string;

  @ApiPropertyOptional({ example: 'complaint' })
  @IsOptional()
  @Transform(trimOrUndefined)
  @IsString()
  @MaxLength(40)
  entityType?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @Transform(trimOrUndefined)
  @IsString()
  @MaxLength(64)
  entityId?: string;

  @ApiPropertyOptional({ enum: AuditActorType })
  @IsOptional()
  @Transform(trimOrUndefined)
  @IsEnum(AuditActorType)
  actorType?: AuditActorType;

  @ApiPropertyOptional({ description: 'Staff user id' })
  @IsOptional()
  @Transform(trimOrUndefined)
  @IsUUID()
  actorId?: string;

  @ApiPropertyOptional({ description: 'From this date (YYYY-MM-DD, Addis Ababa time)' })
  @IsOptional()
  @Transform(trimOrUndefined)
  @IsDateString({ strict: true })
  from?: string;

  @ApiPropertyOptional({ description: 'Up to and including this date (YYYY-MM-DD)' })
  @IsOptional()
  @Transform(trimOrUndefined)
  @IsDateString({ strict: true })
  to?: string;

  @ApiPropertyOptional({ default: 50, minimum: 1, maximum: MAX_PAGE_SIZE })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(MAX_PAGE_SIZE)
  override pageSize: number = 50;
}
