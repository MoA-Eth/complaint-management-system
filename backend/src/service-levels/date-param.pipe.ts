import { BadRequestException, Injectable, type PipeTransform } from '@nestjs/common';

/** A "YYYY-MM-DD" path segment that is a real calendar date. */
@Injectable()
export class DateParamPipe implements PipeTransform<string, string> {
  transform(value: string): string {
    const valid =
      /^\d{4}-\d{2}-\d{2}$/.test(value) &&
      new Date(`${value}T00:00:00.000Z`).toISOString().slice(0, 10) === value;
    if (!valid) {
      throw new BadRequestException({
        code: 'INVALID_DATE',
        message: 'Use a date like 2027-01-07.',
      });
    }
    return value;
  }
}
