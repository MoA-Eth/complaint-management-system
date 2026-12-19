import { ApiProperty } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsDateString } from 'class-validator';
import { trimOrUndefined } from '../common/paging.js';

export class ReportPeriodDto {
  @ApiProperty({ description: 'First day (YYYY-MM-DD, Addis Ababa time)', example: '2026-12-01' })
  @Transform(trimOrUndefined)
  @IsDateString({ strict: true })
  from!: string;

  @ApiProperty({ description: 'Last day, included (YYYY-MM-DD)', example: '2026-12-31' })
  @Transform(trimOrUndefined)
  @IsDateString({ strict: true })
  to!: string;
}
