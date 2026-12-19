import { addisDate, addisDayStart } from './addis-time.js';

describe('Addis Ababa calendar days', () => {
  it('starts the day at 21:00 UTC the evening before', () => {
    expect(addisDayStart('2026-12-19').toISOString()).toBe('2026-12-18T21:00:00.000Z');
  });

  it('gives the local date of an instant', () => {
    expect(addisDate(new Date('2026-12-18T20:59:59.999Z'))).toBe('2026-12-18');
    expect(addisDate(new Date('2026-12-18T21:00:00.000Z'))).toBe('2026-12-19');
    expect(addisDate(new Date('2026-12-31T21:30:00.000Z'))).toBe('2027-01-01');
  });
});
