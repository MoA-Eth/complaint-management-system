import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import {
  Equals,
  IsBoolean,
  IsEmail,
  IsEnum,
  IsIn,
  IsOptional,
  IsString,
  IsUUID,
  Length,
  MaxLength,
  ValidateIf,
  registerDecorator,
} from 'class-validator';
import { normalizeEthiopianMobile } from '../phone.js';
import { REGION_CODES, type RegionCode } from '../regions.js';

/** Trims strings; an empty answer to an optional question becomes undefined. */
const Trim = () =>
  Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim() || undefined : value,
  );

/** Normalizes a valid Ethiopian mobile number to E.164 and rejects anything else. */
function IsEthiopianMobile() {
  return (target: object, propertyName: string) => {
    Transform(({ value }: { value: unknown }) =>
      typeof value === 'string' ? (normalizeEthiopianMobile(value) ?? value) : value,
    )(target, propertyName);
    registerDecorator({
      name: 'isEthiopianMobile',
      target: target.constructor,
      propertyName,
      options: {
        message: 'Enter an Ethiopian mobile number, like 0911 234 567 or 0711 234 567',
      },
      validator: {
        validate: (value: unknown) =>
          typeof value === 'string' && normalizeEthiopianMobile(value) === value,
      },
    });
  };
}

export const CONTACT_METHODS = ['SMS', 'EMAIL', 'NONE'] as const;
export type ContactMethodInput = (typeof CONTACT_METHODS)[number];

// Identity questions apply only once the person has chosen to give their details.
const identified = (dto: SubmitComplaintDto) =>
  typeof dto.isAnonymous === 'boolean' && !dto.isAnonymous;

/** A complaint submitted on the public web portal (FR-001). */
export class SubmitComplaintDto {
  @ApiProperty({ format: 'uuid', description: 'A subcategory, or a category without any' })
  @IsUUID('all', { message: 'Choose what your complaint is about' })
  categoryId!: string;

  @ApiProperty({ minLength: 5, maxLength: 200 })
  @Trim()
  @IsString({ message: 'Enter a short title for your complaint' })
  @Length(5, 200, { message: 'The title must be between 5 and 200 characters' })
  subject!: string;

  @ApiProperty({ minLength: 20, maxLength: 5000 })
  @Trim()
  @IsString({ message: 'Describe what happened' })
  @Length(20, 5000, { message: 'The description must be between 20 and 5,000 characters' })
  description!: string;

  @ApiProperty({ enum: REGION_CODES })
  @IsIn(REGION_CODES, { message: 'Choose the region where this happened' })
  region!: RegionCode;

  @ApiPropertyOptional({ maxLength: 300, description: 'Zone, woreda, kebele or town' })
  @Trim()
  @IsOptional()
  @IsString()
  @MaxLength(300, { message: 'The location must be 300 characters or fewer' })
  locationDetail?: string;

  @ApiPropertyOptional({ maxLength: 200, description: 'Office, service or project concerned' })
  @Trim()
  @IsOptional()
  @IsString()
  @MaxLength(200, { message: 'The office or service must be 200 characters or fewer' })
  relatedOffice?: string;

  @ApiProperty({ description: 'True to submit without giving a name or contact details' })
  @IsBoolean({ message: 'Choose whether to give your name and contact details' })
  isAnonymous!: boolean;

  @ApiPropertyOptional({ maxLength: 150, description: 'Required unless anonymous' })
  @Trim()
  @ValidateIf(identified)
  @IsString({ message: 'Enter your full name' })
  @Length(2, 150, { message: 'Enter your full name' })
  complainantName?: string;

  @ApiPropertyOptional({ enum: CONTACT_METHODS, description: 'Required unless anonymous' })
  @ValidateIf(identified)
  @IsEnum(CONTACT_METHODS, { message: 'Choose how we should contact you' })
  preferredContact?: ContactMethodInput;

  @ApiPropertyOptional({ example: '0911234567', description: 'Required when contact is SMS' })
  @Trim()
  @ValidateIf(
    (dto: SubmitComplaintDto) =>
      identified(dto) && (dto.preferredContact === 'SMS' || dto.complainantPhone !== undefined),
  )
  @IsEthiopianMobile()
  complainantPhone?: string;

  @ApiPropertyOptional({ description: 'Required when contact is EMAIL' })
  @Trim()
  @ValidateIf(
    (dto: SubmitComplaintDto) =>
      identified(dto) && (dto.preferredContact === 'EMAIL' || dto.complainantEmail !== undefined),
  )
  @MaxLength(254, { message: 'Enter an email address like name@example.com' })
  @IsEmail({}, { message: 'Enter an email address like name@example.com' })
  complainantEmail?: string;

  @ApiPropertyOptional({ description: 'Must be true when contact is SMS' })
  @ValidateIf((dto: SubmitComplaintDto) => identified(dto) && dto.preferredContact === 'SMS')
  @Equals(true, { message: 'Agree to receive SMS messages about this complaint' })
  smsConsent?: boolean;

  @ApiPropertyOptional({ enum: ['en', 'am'], default: 'en' })
  @IsOptional()
  @IsIn(['en', 'am'], { message: 'Choose a supported language' })
  preferredLanguage?: 'en' | 'am';
}
