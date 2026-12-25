import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsEnum,
  IsIn,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
} from 'class-validator';
import {
  CommitteeOpinion,
  DecisionAction,
  DecisionOutcome,
  Priority,
} from '../../../generated/prisma/index.js';
import { trimOrUndefined } from '../../common/paging.js';
import { CASE_ACTIONS, type CaseAction } from '../workflow.js';

/** Members besides the lead; a committee is at most ten people. */
export const MAX_COMMITTEE_MEMBERS = 9;

export class SetPriorityDto {
  @ApiProperty({ enum: Priority })
  @IsEnum(Priority, { message: 'Choose a priority' })
  priority: Priority;
}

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

  @ApiPropertyOptional({ description: 'assign: the case officer or committee chairman' })
  @IsOptional()
  @IsUUID('all', { message: 'Choose who will investigate' })
  assigneeId?: string;

  @ApiPropertyOptional({
    type: [String],
    description:
      'assign: committee members besides the chairman; ' +
      'leave out or empty when one person handles the case',
  })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(MAX_COMMITTEE_MEMBERS, {
    message: `A committee has at most ${MAX_COMMITTEE_MEMBERS + 1} people, including the lead`,
  })
  @IsUUID('all', { each: true, message: 'Choose committee members from the list' })
  memberIds?: string[];

  @ApiPropertyOptional({
    enum: Priority,
    description: 'classify (register), or assign on a new case: the case priority',
  })
  @IsOptional()
  @IsEnum(Priority, { message: 'Choose a priority' })
  priority?: Priority;

  @ApiPropertyOptional({ description: 'propose: findings and what was done (internal)' })
  @IsOptional()
  @Transform(trimOrUndefined)
  @IsString()
  @MaxLength(4000)
  summary?: string;

  @ApiPropertyOptional({
    description:
      'propose, reject, mark_duplicate, decide: the response shown to the complainant; ' +
      'await_info: what the complainant is asked for',
  })
  @IsOptional()
  @Transform(trimOrUndefined)
  @IsString()
  @MaxLength(2000)
  response?: string;

  @ApiPropertyOptional({
    enum: DecisionOutcome,
    description: "decide: the senior managers' decision",
  })
  @IsOptional()
  @IsEnum(DecisionOutcome, { message: 'Choose the decision' })
  outcome?: DecisionOutcome;

  @ApiPropertyOptional({
    enum: DecisionAction,
    isArray: true,
    description: 'decide: the actions to take when the complaint is upheld',
  })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(4)
  @IsEnum(DecisionAction, { each: true, message: 'Choose the actions to take' })
  decisionActions?: DecisionAction[];

  @ApiPropertyOptional({ description: 'decide: the body the case is referred to' })
  @IsOptional()
  @Transform(trimOrUndefined)
  @IsString()
  @MaxLength(300)
  referredTo?: string;
}

export class GiveOpinionDto {
  @ApiProperty({ enum: CommitteeOpinion })
  @IsEnum(CommitteeOpinion, { message: 'Choose your opinion' })
  opinion: CommitteeOpinion;

  @ApiPropertyOptional({ description: 'Why; required unless you simply agree' })
  @IsOptional()
  @Transform(trimOrUndefined)
  @IsString()
  @MaxLength(2000)
  note?: string;
}

export class AddNoteDto {
  @ApiProperty()
  @Transform(trimOrUndefined)
  @IsString({ message: 'Write the note' })
  @MaxLength(4000)
  body: string;
}

export class DecisionRecommendationDto {
  @ApiProperty({ description: "The assigned investigator's recommendation to decision-makers" })
  @IsString({ message: 'Write the decision recommendation' })
  @MaxLength(4000)
  recommendation: string;
}
