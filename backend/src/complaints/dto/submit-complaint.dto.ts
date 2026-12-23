import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import {
  ArrayMaxSize,
  Equals,
  IsArray,
  IsBoolean,
  IsDateString,
  IsEmail,
  IsIn,
  IsNumber,
  IsOptional,
  IsString,
  IsUUID,
  Length,
  Matches,
  Max,
  MaxLength,
  Min,
  ValidateIf,
  registerDecorator,
} from 'class-validator';
import { normalizeEthiopianMobile } from '../phone.js';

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

export const INCIDENT_STATUSES = ['COMPLETED', 'ONGOING'] as const;
export const EVIDENCE_OPTIONS = ['HAS_EVIDENCE', 'NO_EVIDENCE', 'KNOWS_LOCATION'] as const;
export const REPORT_KINDS = ['COMPLAINT', 'TIP'] as const;
export const MAX_TIP_TYPES = 10;
/** Birr; well above any realistic estimate, and within the column's precision. */
export const MAX_ESTIMATED_LOSS = 999_999_999_999;

// Identity questions apply to complaints, which are answered by phone, and to confidential tips
// (question 12).
const confidential = (dto: SubmitComplaintDto) =>
  dto.kind === 'COMPLAINT' || dto.isAnonymous === false;

/** "50,000 ብር" or "50 000 birr" -> 50000. Anything that is not a plain amount is left as is. */
const BirrAmount = () =>
  Transform(({ value }: { value: unknown }) => {
    if (typeof value !== 'string') return value;
    const cleaned = value.replace(/ብር|birr|etb/giu, '').replace(/[\s,]/gu, '');
    if (cleaned === '') return undefined;
    return /^\d+(\.\d+)?$/.test(cleaned) ? Number(cleaned) : value;
  });

/**
 * A report from the web form (FR-001): a complaint about a service, or a whistleblower tip.
 * A tip needs only its description and the declaration; a complaint also needs its type, the
 * department and the complainant's name and phone. The service checks those per kind. Property
 * comments give the tip-off form's question numbers. Sent as the `report` field of a multipart
 * request, next to the evidence files.
 */
export class SubmitComplaintDto {
  @ApiPropertyOptional({ enum: REPORT_KINDS, default: 'TIP' })
  @IsOptional()
  @IsIn(REPORT_KINDS, { message: 'Choose whether this is a complaint or a tip' })
  kind?: (typeof REPORT_KINDS)[number];

  // 1.1 Basic information

  @ApiPropertyOptional({ type: [String], format: 'uuid', description: 'Q1: report types' })
  @IsOptional()
  @IsArray({ message: 'Choose what kind of wrongdoing this is' })
  @ArrayMaxSize(MAX_TIP_TYPES)
  @IsUUID('all', { each: true, message: 'Choose what kind of wrongdoing this is from the list' })
  tipTypeIds?: string[];

  @ApiPropertyOptional({ maxLength: 200, description: 'Q1 "Other": describe the type' })
  @Trim()
  @IsOptional()
  @IsString()
  @Length(2, 200, { message: 'Describe the other kind of wrongdoing in 2 to 200 characters' })
  otherTipType?: string;

  @ApiPropertyOptional({
    format: 'uuid',
    description: 'Q2: the department; needed for a complaint',
  })
  @Trim()
  @IsOptional()
  @IsUUID('all', { message: 'Choose where it happened' })
  workUnitId?: string;

  @ApiPropertyOptional({ example: '2026-11-30', description: 'Q3: the day it happened, if known' })
  @Trim()
  @IsOptional()
  @IsDateString({ strict: true }, { message: 'Enter a real date, like 30 11 2026' })
  @Matches(/^\d{4}-\d{2}-\d{2}$/, { message: 'Enter a real date, like 30 11 2026' })
  occurredOn?: string;

  @ApiPropertyOptional({ enum: INCIDENT_STATUSES, description: 'Q3: over, or still going on' })
  @IsOptional()
  @IsIn(INCIDENT_STATUSES, { message: 'Say whether it has happened or is still going on' })
  incidentStatus?: (typeof INCIDENT_STATUSES)[number];

  // 1.2 Details

  // No minimum or maximum: any description is enough. The upload's field size caps it in practice.
  @ApiProperty({ minLength: 1, description: 'Q4' })
  @Trim()
  @IsString({ message: 'Describe what happened' })
  description!: string;

  @ApiPropertyOptional({ maxLength: 500, description: 'Q5: names of the people involved' })
  @Trim()
  @IsOptional()
  @IsString()
  @MaxLength(500, { message: 'The names must be 500 characters or fewer' })
  suspectNames?: string;

  @ApiPropertyOptional({ format: 'uuid', description: 'Q5: where the people involved work' })
  @Trim()
  @IsOptional()
  @IsUUID('all', { message: 'Choose their department from the list' })
  suspectWorkUnitId?: string;

  @ApiPropertyOptional({ example: 50000, description: 'Q6: estimated loss in birr' })
  @BirrAmount()
  @IsOptional()
  @IsNumber(
    { maxDecimalPlaces: 2, allowNaN: false, allowInfinity: false },
    { message: 'Enter the amount in birr, like 50000' },
  )
  @Min(0, { message: 'Enter the amount in birr, like 50000' })
  @Max(MAX_ESTIMATED_LOSS, { message: 'Enter the amount in birr, like 50000' })
  estimatedLossBirr?: number;

  @ApiPropertyOptional({ description: "Q6: damage to the institution's image or practices" })
  @IsOptional()
  @IsBoolean()
  harmToInstitution?: boolean;

  @ApiPropertyOptional({ description: 'Q6: harm done to staff or customers' })
  @IsOptional()
  @IsBoolean()
  harmToPeople?: boolean;

  @ApiPropertyOptional({ maxLength: 300, description: 'Q6: other harm' })
  @Trim()
  @IsOptional()
  @IsString()
  @MaxLength(300, { message: 'The other harm must be 300 characters or fewer' })
  otherHarm?: string;

  // 1.3 Evidence and witnesses

  @ApiPropertyOptional({ enum: EVIDENCE_OPTIONS, description: 'Q7' })
  @IsOptional()
  @IsIn(EVIDENCE_OPTIONS, { message: 'Say whether you have evidence' })
  evidence?: (typeof EVIDENCE_OPTIONS)[number];

  @ApiPropertyOptional({ maxLength: 1000, description: 'Q8: what the evidence is or where it is' })
  @Trim()
  @IsOptional()
  @IsString()
  @MaxLength(1000, { message: 'The evidence note must be 1,000 characters or fewer' })
  evidenceNote?: string;

  @ApiPropertyOptional({ description: 'Q9: people who know about it or can give more information' })
  @IsOptional()
  @IsBoolean({ message: 'Say whether there are witnesses' })
  hasWitnesses?: boolean;

  // 1.4 Earlier reporting and conflict of interest

  @ApiPropertyOptional({ description: 'Q10: reported to another body before' })
  @IsOptional()
  @IsBoolean({ message: 'Say whether you have reported this before' })
  reportedElsewhere?: boolean;

  @ApiPropertyOptional({ maxLength: 300, description: 'Q10: where it was reported' })
  @Trim()
  @IsOptional()
  @IsString()
  @MaxLength(300, { message: 'Where you reported it must be 300 characters or fewer' })
  reportedElsewhereTo?: string;

  @ApiPropertyOptional({ description: 'Q11: the reporter has a personal interest in the matter' })
  @IsOptional()
  @IsBoolean({ message: 'Say whether you have a personal interest in this matter' })
  hasConflictOfInterest?: boolean;

  // 1.5 The reporter

  @ApiPropertyOptional({
    description: 'Q12, tips only: true (the default) = anonymous, false = confidential',
  })
  @IsOptional()
  @IsBoolean({ message: 'Choose how you want to report' })
  isAnonymous?: boolean;

  @ApiPropertyOptional({
    maxLength: 150,
    description: 'Required for a complaint or confidential tip',
  })
  @Trim()
  @ValidateIf(confidential)
  @IsString({ message: 'Enter your full name' })
  @Length(2, 150, { message: 'Enter your full name' })
  complainantName?: string;

  @ApiPropertyOptional({
    example: '0911234567',
    description: 'Required for a complaint or confidential tip',
  })
  @Trim()
  @ValidateIf(confidential)
  @IsEthiopianMobile()
  complainantPhone?: string;

  @ApiPropertyOptional({ description: 'Optional for a confidential report' })
  @Trim()
  @ValidateIf((dto: SubmitComplaintDto) => confidential(dto) && dto.complainantEmail !== undefined)
  @MaxLength(254, { message: 'Enter an email address like name@example.com' })
  @IsEmail({}, { message: 'Enter an email address like name@example.com' })
  complainantEmail?: string;

  @ApiProperty({ description: 'Q13: the information is true and given in good faith' })
  @Equals(true, { message: 'Confirm that the information you have given is true' })
  declaredTruthful!: boolean;

  @ApiPropertyOptional({ enum: ['en', 'am', 'om', 'ti', 'so', 'aa'], default: 'en' })
  @IsOptional()
  @IsIn(['en', 'am', 'om', 'ti', 'so', 'aa'], { message: 'Choose a supported language' })
  preferredLanguage?: 'en' | 'am' | 'om' | 'ti' | 'so' | 'aa';
}
