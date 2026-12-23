// Writes translations.csv for translators: one row per public string, one column per language.
// Usage: npm run i18n:export [-- path/to/translations.csv]
import { writeFileSync } from 'node:fs';
import { COLUMNS, flatten, PUBLIC_SECTIONS, readLocale } from './i18n-shared.mjs';

const out = process.argv[2] ?? 'translations.csv';
const locales = Object.fromEntries(
  COLUMNS.map(([code]) => [code, new Map(flatten(readLocale(code)))]),
);
const cell = (value) => `"${String(value ?? '').replaceAll('"', '""')}"`;

const rows = [['key', ...COLUMNS.map(([, name]) => name)].map(cell).join(',')];
for (const [key] of flatten(readLocale('en'))) {
  if (!PUBLIC_SECTIONS.includes(key.split('.')[0])) continue;
  rows.push([key, ...COLUMNS.map(([code]) => locales[code].get(key))].map(cell).join(','));
}
// The byte-order mark makes Excel read the file as UTF-8, so Ethiopic text shows correctly.
writeFileSync(out, `\uFEFF${rows.join('\r\n')}\r\n`, 'utf8');
console.log(`Wrote ${rows.length - 1} strings to ${out}`);
