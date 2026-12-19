/**
 * Calendar days in Ethiopia's time zone. Africa/Addis_Ababa is UTC+3 all year (no daylight
 * saving), so a day starts at 21:00 UTC the evening before.
 */
const OFFSET_MS = 3 * 3_600_000;
export const DAY_MS = 86_400_000;

/** The Addis Ababa calendar date of an instant, as YYYY-MM-DD. */
export function addisDate(instant: Date): string {
  return new Date(instant.getTime() + OFFSET_MS).toISOString().slice(0, 10);
}

/** The instant a YYYY-MM-DD day starts in Addis Ababa. */
export function addisDayStart(date: string): Date {
  return new Date(`${date}T00:00:00+03:00`);
}
