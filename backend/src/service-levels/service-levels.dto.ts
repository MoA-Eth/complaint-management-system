import { ApiProperty } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsDateString, IsInt, IsString, Length, Max, Min } from 'class-validator';

const DAYS_MESSAGE = 'Enter a whole number of working days from 1 to 365';

/** Target resolution time for each priority, in working days. */
export class UpdateServiceLevelsDto {
  @ApiProperty({ minimum: 1, maximum: 365 })
  @IsInt({ message: DAYS_MESSAGE })
  @Min(1, { message: DAYS_MESSAGE })
  @Max(365, { message: DAYS_MESSAGE })
  CRITICAL: number;

  @ApiProperty({ minimum: 1, maximum: 365 })
  @IsInt({ message: DAYS_MESSAGE })
  @Min(1, { message: DAYS_MESSAGE })
  @Max(365, { message: DAYS_MESSAGE })
  HIGH: number;

  @ApiProperty({ minimum: 1, maximum: 365 })
  @IsInt({ message: DAYS_MESSAGE })
  @Min(1, { message: DAYS_MESSAGE })
  @Max(365, { message: DAYS_MESSAGE })
  MEDIUM: number;

  @ApiProperty({ minimum: 1, maximum: 365 })
  @IsInt({ message: DAYS_MESSAGE })
  @Min(1, { message: DAYS_MESSAGE })
  @Max(365, { message: DAYS_MESSAGE })
  LOW: number;
}

export class AddHolidayDto {
  @ApiProperty({ example: '2027-01-07', description: 'Gregorian date' })
  @IsDateString({ strict: true }, { message: 'Choose a date' })
  @Length(10, 10, { message: 'Choose a date' })
  date: string;

  @ApiProperty({ example: 'Ethiopian Christmas (Genna)' })
  @Transform(({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value))
  @IsString()
  @Length(2, 120, { message: 'Enter the holiday name (2 to 120 characters)' })
  name: string;
}
