import { ApiProperty } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsIn, IsString, Length } from 'class-validator';

const trim = ({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value);

export class CommitteeDecisionDto {
  @ApiProperty({ enum: ['RESOLVED', 'ESCALATED', 'NEEDS_FOLLOWUP', 'DISMISSED'] })
  @IsIn(['RESOLVED', 'ESCALATED', 'NEEDS_FOLLOWUP', 'DISMISSED'])
  outcome: 'RESOLVED' | 'ESCALATED' | 'NEEDS_FOLLOWUP' | 'DISMISSED';

  @ApiProperty({ maxLength: 5000 })
  @Transform(trim)
  @IsString()
  @Length(1, 5000)
  decision: string;
}
