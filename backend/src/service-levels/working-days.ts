import { DAY_MS } from '../common/addis-time.js';

/**
 * Working-day arithmetic in Addis Ababa time (UTC+3, no daylight saving). Saturdays, Sundays and
 * the listed public holidays (YYYY-MM-DD) do not count.
 */
const ADDIS_OFFSET_MS = 3 * 3_600_000;

function isWorkingDay(local: Date, holidays: ReadonlySet<string>): boolean {
  const weekday = local.getUTCDay();
  return weekday !== 0 && weekday !== 6 && !holidays.has(local.toISOString().slice(0, 10));
}

/**
 * The instant `days` working days after `start`, at the same time of day. A case received on a
 * Friday afternoon with one working day is due on Monday afternoon.
 */
export function addWorkingDays(start: Date, days: number, holidays: ReadonlySet<string>): Date {
  let local = new Date(start.getTime() + ADDIS_OFFSET_MS);
  let left = days;
  while (left > 0) {
    local = new Date(local.getTime() + DAY_MS);
    if (isWorkingDay(local, holidays)) left -= 1;
  }
  return new Date(local.getTime() - ADDIS_OFFSET_MS);
}
