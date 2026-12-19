import type { LocalizedName } from '@/api/complaints';

/** Dates and times are shown in Ethiopian local time (EAT), whatever the device's time zone. */
const TIME_ZONE = 'Africa/Addis_Ababa';

export function formatDateTime(iso: string, language: string): string {
  return new Intl.DateTimeFormat(language === 'en' ? 'en-GB' : language, {
    dateStyle: 'long',
    timeStyle: 'short',
    timeZone: TIME_ZONE,
  }).format(new Date(iso));
}

export function formatTime(iso: string, language: string): string {
  return new Intl.DateTimeFormat(language === 'en' ? 'en-GB' : language, {
    timeStyle: 'short',
    timeZone: TIME_ZONE,
  }).format(new Date(iso));
}

/** The name in the current language, falling back to English until a translation exists. */
export function localized(name: LocalizedName, language: string): string {
  return (language === 'am' ? name.am : null) ?? name.en;
}
