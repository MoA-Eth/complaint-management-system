import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsDateString, IsOptional, IsString, IsUUID, MaxLength, MinLength } from 'class-validator';
import { trimOrUndefined } from '../../common/paging.js';

export class DecisionResponseDto {
  @ApiProperty({ format: 'uuid' })
  @IsUUID('all', { message: 'Choose a complaint' })
  complaintId: string;

  @ApiProperty({ maxLength: 10000 })
  @Transform(trimOrUndefined)
  @IsString()
  @MinLength(1, { message: 'Enter the decision taken' })
  @MaxLength(10000)
  decisionTaken: string;

  @ApiProperty({ format: 'date' })
  @IsDateString({}, { message: 'Enter the decision date' })
  decisionDate: string;

  @ApiPropertyOptional({ maxLength: 4000 })
  @IsOptional()
  @Transform(trimOrUndefined)
  @IsString()
  @MaxLength(4000)
  remark?: string;
}
