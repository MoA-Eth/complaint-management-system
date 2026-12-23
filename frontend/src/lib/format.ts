import type { LocalizedName } from '@/api/complaints';

/** Dates and times are shown in Ethiopian local time (EAT), whatever the device's time zone. */
const TIME_ZONE = 'Africa/Addis_Ababa';

export function formatDateTime(iso: string, language: string): string {
  return new Intl.DateTimeFormat(locale(language), {
    dateStyle: 'long',
    timeStyle: 'short',
    timeZone: TIME_ZONE,
  }).format(new Date(iso));
}

/** "23 Dec 2026", in Ethiopian local time: for lists, where a long date wraps. */
export function formatMediumDate(iso: string, language: string): string {
  return new Intl.DateTimeFormat(locale(language), {
    dateStyle: 'medium',
    timeZone: TIME_ZONE,
  }).format(new Date(iso));
}

export function formatTime(iso: string, language: string): string {
  return new Intl.DateTimeFormat(locale(language), {
    timeStyle: 'short',
    timeZone: TIME_ZONE,
  }).format(new Date(iso));
}

/** The browser's formatting rules for the language, or British English where it has none. */
const locale = (language: string) =>
  language !== 'en' && Intl.DateTimeFormat.supportedLocalesOf(language).length > 0
    ? language
    : 'en-GB';

export function formatNumber(value: number, language: string): string {
  return new Intl.NumberFormat(locale(language)).format(value);
}

/** 1,284 / 12.9K / 4.2M: for headline figures that must stay short. */
export function formatCompact(value: number, language: string): string {
  if (Math.abs(value) < 10_000) return formatNumber(value, language);
  return new Intl.NumberFormat(locale(language), {
    notation: 'compact',
    maximumFractionDigits: 1,
  }).format(value);
}

/** "18 Dec" for a YYYY-MM-DD calendar date (no time zone shift). */
export function formatShortDate(date: string, language: string): string {
  return new Intl.DateTimeFormat(locale(language), {
    day: 'numeric',
    month: 'short',
    timeZone: 'UTC',
  }).format(new Date(`${date}T00:00:00Z`));
}

/** "Thursday 18 December" for a YYYY-MM-DD calendar date. */
export function formatLongDate(date: string, language: string): string {
  return new Intl.DateTimeFormat(locale(language), {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    timeZone: 'UTC',
  }).format(new Date(`${date}T00:00:00Z`));
}

/** "30 November 2026" for a YYYY-MM-DD calendar date. */
export function formatCalendarDate(date: string, language: string): string {
  return new Intl.DateTimeFormat(locale(language), {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(new Date(`${date}T00:00:00Z`));
}

/** The name in the current language, falling back to English until a translation exists. */
export function localized(name: LocalizedName, language: string): string {
  const translated = language === 'en' ? null : name[language as keyof LocalizedName];
  return translated || name.en;
}
