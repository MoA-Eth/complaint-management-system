import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import {
  IsBoolean,
  IsInt,
  IsOptional,
  IsString,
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

  @ApiPropertyOptional({ description: 'false hides it from the public form; reports keep it' })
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
