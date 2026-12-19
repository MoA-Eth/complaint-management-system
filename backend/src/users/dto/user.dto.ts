import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsBoolean, IsEmail, IsEnum, IsOptional, IsString, Length } from 'class-validator';
import { StaffRole } from '../../../generated/prisma/index.js';

const trim = ({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value);

export class CreateUserDto {
  @ApiProperty({ example: 'abebe.kebede@moa.gov.et' })
  @Transform(trim)
  @IsEmail({}, { message: 'Enter an email address like name@moa.gov.et' })
  @Length(3, 254)
  email: string;

  @ApiProperty({ example: 'Abebe Kebede' })
  @Transform(trim)
  @IsString()
  @Length(2, 150, { message: 'Enter the full name (2 to 150 characters)' })
  fullName: string;

  @ApiProperty({ enum: StaffRole })
  @IsEnum(StaffRole, { message: 'Choose a role' })
  role: StaffRole;
}

export class UpdateUserDto {
  @ApiPropertyOptional()
  @IsOptional()
  @Transform(trim)
  @IsString()
  @Length(2, 150, { message: 'Enter the full name (2 to 150 characters)' })
  fullName?: string;

  @ApiPropertyOptional({ enum: StaffRole })
  @IsOptional()
  @IsEnum(StaffRole, { message: 'Choose a role' })
  role?: StaffRole;

  @ApiPropertyOptional({ description: 'false disables the account and signs it out' })
  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}
