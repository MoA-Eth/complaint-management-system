import { ApiProperty } from '@nestjs/swagger';
import { IsString, Matches } from 'class-validator';

/**
 * The tracking code alone finds and unlocks the report. Sent in a POST body, not the URL, so the
 * code never appears in access logs.
 */
export class TrackComplaintDto {
  @ApiProperty({ example: 'ABCD-K7MX-4P2R' })
  @IsString({ message: 'Enter your tracking code' })
  @Matches(/^[\s-]*(?:[0-9A-Za-z][\s-]*){12}$/, {
    message: 'Enter the 12-character tracking code, like ABCD-K7MX-4P2R',
  })
  trackingCode!: string;
}
