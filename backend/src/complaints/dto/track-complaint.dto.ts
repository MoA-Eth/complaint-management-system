import { ApiProperty } from '@nestjs/swagger';
import { IsString, Length, Matches } from 'class-validator';

/** Sent in a POST body, not the URL, so the tracking code never appears in access logs. */
export class TrackComplaintDto {
  @ApiProperty({ example: 'CMP-2026-00001256' })
  @IsString({ message: 'Enter your reference number' })
  @Matches(/^\s*[A-Za-z]{3}-\d{4}-\d{8}\s*$/, {
    message: 'Enter the reference number exactly as given, like CMP-2026-00001256',
  })
  referenceNumber!: string;

  @ApiProperty({ example: 'K7MX-4P2R' })
  @IsString({ message: 'Enter your tracking code' })
  @Length(8, 20, { message: 'Enter the 8-character tracking code, like K7MX-4P2R' })
  trackingCode!: string;
}
