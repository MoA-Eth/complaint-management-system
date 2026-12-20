import { ApiProperty } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsString, Length } from 'class-validator';

const trim = ({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value);

export class AddInternalNoteDto {
  @ApiProperty({ maxLength: 5000 })
  @Transform(trim)
  @IsString({ message: 'Enter an investigation note' })
  @Length(1, 5000, { message: 'The note must be 5,000 characters or fewer' })
  note: string;
}
