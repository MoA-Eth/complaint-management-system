import { ArrayMaxSize, ArrayMinSize, IsArray, IsString, IsUUID, Length } from 'class-validator';

export class CreateComplaintCommitteeDto {
  @IsString()
  @Length(2, 150)
  name: string;

  @IsUUID('all')
  chairId: string;

  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(50)
  @IsUUID('all', { each: true })
  memberIds: string[];
}
