// Reads a filled-in translations.csv back into the language files. Empty cells are skipped (the
// page shows English there); English itself is never changed.
// Usage: npm run i18n:import [-- path/to/translations.csv]
import { readFileSync, writeFileSync } from 'node:fs';
import { COLUMNS, LOCALES, flatten, placeholders, readLocale } from './i18n-shared.mjs';

const file = process.argv[2] ?? 'translations.csv';
const text = readFileSync(file, 'utf8').replace(/^\uFEFF/, '');

/** RFC 4180 CSV: quoted cells may contain commas, quotes ("") and line breaks. */
function parse(csv) {
  const rows = [];
  let row = [];
  let cell = '';
  let quoted = false;
  for (let i = 0; i < csv.length; i++) {
    const c = csv[i];
    if (quoted) {
      if (c === '"' && csv[i + 1] === '"') ((cell += '"'), i++);
      else if (c === '"') quoted = false;
      else cell += c;
    } else if (c === '"') quoted = true;
    else if (c === ',') (row.push(cell), (cell = ''));
    else if (c === '\n' || c === '\r') {
      if (c === '\r' && csv[i + 1] === '\n') i++;
      (row.push(cell), rows.push(row), (row = []), (cell = ''));
    } else cell += c;
  }
  if (cell || row.length) (row.push(cell), rows.push(row));
  return rows.filter((r) => r.some((value) => value !== ''));
}

const [header, ...rows] = parse(text);
const english = new Map(flatten(readLocale('en')));
const problems = [];
for (const [code, name] of COLUMNS) {
  if (code === 'en') continue;
  const column = header.indexOf(name);
  if (column < 0) continue;
  const strings = readLocale(code);
  let changed = 0;
  for (const row of rows) {
    const [key] = row;
    // Kept exactly as typed (some strings end in a space); blank cells mean "not translated".
    const value = row[column] ?? '';
    if (!value.trim() || !english.has(key)) continue;
    if (placeholders(value) !== placeholders(english.get(key))) {
      problems.push(`${name} ${key}: keep the {{...}} parts exactly as in English`);
      continue;
    }
    // Set the value at its dotted path, creating sections as needed.
    const parts = key.split('.');
    let node = strings;
    for (const part of parts.slice(0, -1)) node = node[part] ??= {};
    if (node[parts.at(-1)] !== value) ((node[parts.at(-1)] = value), changed++);
  }
  writeFileSync(new URL(`${code}.json`, LOCALES), `${JSON.stringify(strings, null, 2)}\n`);
  console.log(`${name}: ${changed} strings updated`);
}
if (problems.length) {
  console.log(`\nSkipped ${problems.length}:\n${problems.join('\n')}`);
  process.exitCode = 1;
}
