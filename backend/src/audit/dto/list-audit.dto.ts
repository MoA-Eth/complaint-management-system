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

const trimOrUndefined = ({ value }: { value: unknown }) => {
  if (typeof value !== 'string') return value;
  const trimmed = value.trim();
  return trimmed === '' ? undefined : trimmed;
};

export class ListAuditDto {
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

  @ApiPropertyOptional({ description: 'The `nextCursor` of the previous page' })
  @IsOptional()
  @Transform(trimOrUndefined)
  @Matches(/^\d{1,19}$/)
  cursor?: string;

  @ApiPropertyOptional({ default: 50, maximum: 200 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(200)
  limit: number = 50;
}
