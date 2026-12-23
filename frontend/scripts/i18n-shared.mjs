// Shared by i18n-export and i18n-import: which strings the public sees, and the CSV columns.
import { readFileSync } from 'node:fs';

export const LOCALES = new URL('../src/i18n/locales/', import.meta.url);

/** The sections shown on the public pages (start page, forms, confirmation, tracking). */
export const PUBLIC_SECTIONS = [
  'common',
  'footer',
  'header',
  'home',
  'submit',
  'errors',
  'submitted',
  'track',
  'status',
  'statusDetail',
  'notFound',
  'error',
  'feedback',
];

/** CSV columns after "key", in order. */
export const COLUMNS = [
  ['en', 'English'],
  ['am', 'Amharic'],
  ['om', 'Afaan Oromoo'],
  ['ti', 'Tigrinya'],
  ['so', 'Somali'],
  ['aa', 'Afar'],
];

export const readLocale = (code) =>
  JSON.parse(readFileSync(new URL(`${code}.json`, LOCALES), 'utf8'));

/** [["submit.incident.ONGOING", "It is still going on"], ...] */
export function flatten(value, prefix = '') {
  if (typeof value !== 'object' || value === null) return [[prefix, value]];
  return Object.entries(value).flatMap(([key, child]) =>
    flatten(child, prefix ? `${prefix}.${key}` : key),
  );
}

export const placeholders = (text) => (String(text).match(/\{\{[^}]+\}\}/g) ?? []).sort().join();
