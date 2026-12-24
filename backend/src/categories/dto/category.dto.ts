import { ApiPropertyOptional, ApiProperty } from '@nestjs/swagger';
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

const trim = ({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value);
/** An empty Amharic name means "not translated yet". */
const trimToNull = ({ value }: { value: unknown }) => {
  if (typeof value !== 'string') return value;
  const trimmed = value.trim();
  return trimmed === '' ? null : trimmed;
};

export class CreateCategoryDto {
  @ApiPropertyOptional({
    enum: ['COMPLAINT', 'TIP'],
    default: 'TIP',
    description: 'Which form lists it. A subcategory takes its parent’s kind.',
  })
  @IsOptional()
  @IsIn(['COMPLAINT', 'TIP'], { message: 'Choose earlier report types or tip types' })
  kind?: 'COMPLAINT' | 'TIP';

  @ApiPropertyOptional({
    description: 'Parent category for a subcategory; omit for a top-level one',
  })
  @IsOptional()
  @IsUUID()
  parentId?: string;

  @ApiProperty({ example: 'Delay in fertiliser delivery' })
  @Transform(trim)
  @IsString()
  @Length(2, 120, { message: 'Enter the English name (2 to 120 characters)' })
  nameEn: string;

  @ApiPropertyOptional({ nullable: true })
  @IsOptional()
  @Transform(trimToNull)
  @ValidateIf((_, value) => value !== null)
  @IsString()
  @Length(1, 120, { message: 'The Amharic name must be 120 characters or fewer' })
  nameAm?: string | null;

  @ApiPropertyOptional({
    description: 'Names in Afaan Oromo (om), Tigrinya (ti), Somali (so) and Afar (aa)',
    example: { om: '...', ti: '...' },
  })
  @IsOptional()
  @IsObject()
  nameI18n?: Record<string, string | null>;

  @ApiPropertyOptional({ default: false })
  @IsOptional()
  @IsBoolean()
  isSensitive?: boolean;

  @ApiPropertyOptional({ default: false, description: 'Usually handled by a committee' })
  @IsOptional()
  @IsBoolean()
  committeeByDefault?: boolean;

  @ApiPropertyOptional({ description: 'Lower numbers are listed first' })
  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(10_000)
  sortOrder?: number;
}

export class UpdateCategoryDto {
  @ApiPropertyOptional()
  @IsOptional()
  @Transform(trim)
  @IsString()
  @Length(2, 120, { message: 'Enter the English name (2 to 120 characters)' })
  nameEn?: string;

  @ApiPropertyOptional({ nullable: true })
  @IsOptional()
  @Transform(trimToNull)
  @ValidateIf((_, value) => value !== null)
  @IsString()
  @Length(1, 120, { message: 'The Amharic name must be 120 characters or fewer' })
  nameAm?: string | null;

  @ApiPropertyOptional({
    description: 'Names in Afaan Oromo (om), Tigrinya (ti), Somali (so) and Afar (aa)',
    example: { om: '...', ti: '...' },
  })
  @IsOptional()
  @IsObject()
  nameI18n?: Record<string, string | null>;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  isSensitive?: boolean;

  @ApiPropertyOptional({ description: 'Usually handled by a committee' })
  @IsOptional()
  @IsBoolean()
  committeeByDefault?: boolean;

  @ApiPropertyOptional({ description: 'false hides it from the public form; complaints keep it' })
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
