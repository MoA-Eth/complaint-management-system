import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsIn, IsOptional, IsString, IsUUID, MaxLength } from 'class-validator';
import { trimOrUndefined } from '../../common/paging.js';
import { CASE_ACTIONS, type CaseAction } from '../workflow.js';

export class CaseActionDto {
  @ApiProperty({ enum: CASE_ACTIONS })
  @IsIn(CASE_ACTIONS, { message: 'Choose what to do with the case' })
  action: CaseAction;

  @ApiPropertyOptional({ description: 'Reason or note; required to reject, return or reopen' })
  @IsOptional()
  @Transform(trimOrUndefined)
  @IsString()
  @MaxLength(4000)
  note?: string;

  @ApiPropertyOptional({ description: 'assign: the responsible work unit' })
  @IsOptional()
  @IsUUID('all', { message: 'Choose a work unit' })
  workUnitId?: string;

  @ApiPropertyOptional({ description: 'assign: the investigator' })
  @IsOptional()
  @IsUUID('all', { message: 'Choose who will investigate' })
  assigneeId?: string;

  @ApiPropertyOptional({ description: 'propose: findings and what was done (internal)' })
  @IsOptional()
  @Transform(trimOrUndefined)
  @IsString()
  @MaxLength(4000)
  summary?: string;

  @ApiPropertyOptional({
    description: 'propose, reject, mark_duplicate: the response shown to the complainant',
  })
  @IsOptional()
  @Transform(trimOrUndefined)
  @IsString()
  @MaxLength(2000)
  response?: string;
}

export class AddNoteDto {
  @ApiProperty()
  @Transform(trimOrUndefined)
  @IsString({ message: 'Write the note' })
  @MaxLength(4000)
  body: string;
}

export class AssigneesQueryDto {
  @ApiProperty()
  @IsUUID()
  workUnitId: string;
}
