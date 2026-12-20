import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsInt, IsOptional, IsString, Max, MaxLength, Min } from 'class-validator';
import { TrackComplaintDto } from './track-complaint.dto.js';

const trimToUndefined = ({ value }: { value: unknown }) =>
  typeof value === 'string' ? value.trim() || undefined : value;

const RATING_MESSAGE = 'Choose how satisfied you are';

/** The complainant's rating once their complaint is resolved (US-045), with their tracking details. */
export class GiveFeedbackDto extends TrackComplaintDto {
  @ApiProperty({ minimum: 1, maximum: 5, description: '1 Very dissatisfied ... 5 Very satisfied' })
  @IsInt({ message: RATING_MESSAGE })
  @Min(1, { message: RATING_MESSAGE })
  @Max(5, { message: RATING_MESSAGE })
  rating!: number;

  @ApiPropertyOptional({ maxLength: 2000 })
  @IsOptional()
  @Transform(trimToUndefined)
  @IsString({ message: 'Write your comment as text' })
  @MaxLength(2000, { message: 'Write your comment in 2,000 characters or fewer' })
  comment?: string;
}
