import { ApiProperty } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsString, Length } from 'class-validator';
import { TrackComplaintDto } from './track-complaint.dto.js';

const trim = ({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value);

/** The complainant's answer to a request for information, with their tracking details. */
export class ReplyComplaintDto extends TrackComplaintDto {
  @ApiProperty({ maxLength: 4000 })
  @Transform(trim)
  @IsString({ message: 'Write your answer' })
  @Length(1, 4000, { message: 'Write your answer in 4,000 characters or fewer' })
  message!: string;
}
