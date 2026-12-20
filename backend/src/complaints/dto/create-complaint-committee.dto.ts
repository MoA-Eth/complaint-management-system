import { ApiProperty } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { ArrayMinSize, IsArray, IsUUID, Length } from 'class-validator';

const trim = ({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value);

export class CreateComplaintCommitteeDto {
  @ApiProperty({ maxLength: 150 })
  @Transform(trim)
  @Length(2, 150)
  name: string;

  @ApiProperty({ format: 'uuid' })
  @IsUUID()
  chairId: string;

  @ApiProperty({ type: [String], format: 'uuid' })
  @IsArray()
  @ArrayMinSize(1)
  @IsUUID('all', { each: true })
  memberIds: string[];
}
