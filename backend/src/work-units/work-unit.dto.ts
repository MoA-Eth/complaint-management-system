import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import {
  IsBoolean,
  IsIn,
  IsInt,
  IsObject,
  IsOptional,
  IsString,
  IsUUID,
  Length,
  Max,
  Min,
  ValidateIf,
} from 'class-validator';
import { WORK_UNIT_LEVELS, type WorkUnitLevel } from './work-unit-levels.js';

const trim = ({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value);
/** An empty Amharic name means "not translated yet". */
const trimToNull = ({ value }: { value: unknown }) => {
  if (typeof value !== 'string') return value;
  const trimmed = value.trim();
  return trimmed === '' ? null : trimmed;
};

const LEVEL_MESSAGE = 'Choose a level';

export class CreateWorkUnitDto {
  @ApiProperty({ example: 'Finance and Procurement Directorate' })
  @Transform(trim)
  @IsString()
  @Length(2, 150, { message: 'Enter the English name (2 to 150 characters)' })
  nameEn: string;

  @ApiPropertyOptional({ nullable: true })
  @IsOptional()
  @Transform(trimToNull)
  @ValidateIf((_, value) => value !== null)
  @IsString()
  @Length(1, 150, { message: 'The Amharic name must be 150 characters or fewer' })
  nameAm?: string | null;

  @ApiPropertyOptional({
    description: 'Names in Afaan Oromo (om), Tigrinya (ti), Somali (so) and Afar (aa)',
    example: { om: '...', ti: '...' },
  })
  @IsOptional()
  @IsObject()
  nameI18n?: Record<string, string | null>;

  @ApiProperty({ enum: WORK_UNIT_LEVELS })
  @IsIn(WORK_UNIT_LEVELS, { message: LEVEL_MESSAGE })
  level: WorkUnitLevel;

  @ApiPropertyOptional({ nullable: true, description: 'The unit above this one; omit at the top' })
  @IsOptional()
  @ValidateIf((_, value) => value !== null)
  @IsUUID()
  parentId?: string | null;

  @ApiPropertyOptional({ description: 'Lower numbers are listed first' })
  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(10_000)
  sortOrder?: number;
}

export class UpdateWorkUnitDto {
  @ApiPropertyOptional()
  @IsOptional()
  @Transform(trim)
  @IsString()
  @Length(2, 150, { message: 'Enter the English name (2 to 150 characters)' })
  nameEn?: string;

  @ApiPropertyOptional({ nullable: true })
  @IsOptional()
  @Transform(trimToNull)
  @ValidateIf((_, value) => value !== null)
  @IsString()
  @Length(1, 150, { message: 'The Amharic name must be 150 characters or fewer' })
  nameAm?: string | null;

  @ApiPropertyOptional({
    description: 'Names in Afaan Oromo (om), Tigrinya (ti), Somali (so) and Afar (aa)',
    example: { om: '...', ti: '...' },
  })
  @IsOptional()
  @IsObject()
  nameI18n?: Record<string, string | null>;

  @ApiPropertyOptional({ enum: WORK_UNIT_LEVELS })
  @IsOptional()
  @IsIn(WORK_UNIT_LEVELS, { message: LEVEL_MESSAGE })
  level?: WorkUnitLevel;

  @ApiPropertyOptional({ nullable: true, description: 'null moves it to the top' })
  @IsOptional()
  @ValidateIf((_, value) => value !== null)
  @IsUUID()
  parentId?: string | null;

  @ApiPropertyOptional({ description: 'false hides it from forms and lists; cases keep it' })
  @IsOptional()
  @IsBoolean()
  isActive?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(10_000)
  sortOrder?: number;
}
