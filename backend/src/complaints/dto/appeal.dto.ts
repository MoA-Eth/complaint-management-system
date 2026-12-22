import { ApiProperty } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsNotEmpty, IsString, MaxLength } from 'class-validator';
import { TrackComplaintDto } from './track-complaint.dto.js';

const REASON_MESSAGE = 'Say why you disagree with the outcome';

/** The complainant asks for the outcome to be looked at again, with their tracking code. */
export class AppealDto extends TrackComplaintDto {
  @ApiProperty({ maxLength: 4000, description: 'Why the complainant disagrees with the outcome' })
  @Transform(({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value))
  @IsString({ message: REASON_MESSAGE })
  @IsNotEmpty({ message: REASON_MESSAGE })
  @MaxLength(4000, { message: 'Write your reason in 4,000 characters or fewer' })
  reason!: string;
}
