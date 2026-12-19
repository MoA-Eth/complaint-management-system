import {
  formatReferenceNumber,
  normalizeReferenceNumber,
  referenceScope,
  referenceYear,
} from './reference-number.js';

describe('reference numbers', () => {
  it('formats the BRD example', () => {
    expect(formatReferenceNumber('CMP-2026', 1256)).toBe('CMP-2026-00001256');
  });

  it('rejects sequences that do not fit eight digits', () => {
    expect(() => formatReferenceNumber('CMP-2026', 0)).toThrow(RangeError);
    expect(() => formatReferenceNumber('CMP-2026', 100_000_000)).toThrow(RangeError);
    expect(() => formatReferenceNumber('CMP-2026', 1.5)).toThrow(RangeError);
  });

  it('uses the year in Addis Ababa time, which is ahead of UTC on New Year', () => {
    // 22:00 UTC on 31 December is already 1 January in Addis Ababa (UTC+3).
    const newYearInAddis = new Date('2026-12-31T22:00:00Z');
    expect(referenceYear(newYearInAddis)).toBe(2027);
    expect(referenceScope(newYearInAddis)).toBe('CMP-2027');
    expect(referenceYear(new Date('2026-12-31T20:59:59Z'))).toBe(2026);
  });

  it('accepts references typed in lower case or with spaces', () => {
    expect(normalizeReferenceNumber(' cmp-2026-00001256 ')).toBe('CMP-2026-00001256');
  });
});
