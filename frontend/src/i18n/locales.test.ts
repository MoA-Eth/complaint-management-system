import aa from './locales/aa.json';
import am from './locales/am.json';
import en from './locales/en.json';
import om from './locales/om.json';
import so from './locales/so.json';
import ti from './locales/ti.json';
import { isRecord } from '@/lib/guards';

/** "submit.incident.ONGOING" style paths to every string. */
function keys(value: unknown, prefix = ''): string[] {
  if (typeof value !== 'object' || value === null) return [prefix];
  return Object.entries(value).flatMap(([key, child]) =>
    keys(child, prefix ? `${prefix}.${key}` : key),
  );
}

/** What the public sees: the start page, the complaint form, its confirmation and tracking. */
const PUBLIC_SECTIONS = [
  'common',
  'language',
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
];

const placeholders = (text: string) => (text.match(/\{\{[^}]+\}\}/g) ?? []).sort();
const lookup = (source: unknown, path: string): unknown =>
  path.split('.').reduce<unknown>((node, key) => (isRecord(node) ? node[key] : undefined), source);

describe('translations', () => {
  const enKeys = keys(en);
  const amKeys = keys(am);

  it('translates every public string into Amharic', () => {
    const missing = enKeys.filter(
      (key) => PUBLIC_SECTIONS.includes(key.split('.')[0]) && !amKeys.includes(key),
    );
    expect(missing).toEqual([]);
  });

  it('has no Amharic strings that English does not have (renamed or removed keys)', () => {
    expect(amKeys.filter((key) => !enKeys.includes(key))).toEqual([]);
  });

  it('keeps the same {{placeholders}} in both languages', () => {
    const mismatched = amKeys.filter((key) => {
      const english = lookup(en, key);
      const amharic = lookup(am, key);
      return (
        typeof english === 'string' &&
        typeof amharic === 'string' &&
        placeholders(english).join() !== placeholders(amharic).join()
      );
    });
    expect(mismatched).toEqual([]);
  });

  // Afaan Oromo, Tigrinya, Somali and Afar are filled in by translators; missing text shows in
  // English, so they only must not invent keys or lose placeholders.
  it.each([
    ['om', om],
    ['ti', ti],
    ['so', so],
    ['aa', aa],
  ])('keeps %s in step with English', (_language, strings) => {
    const english = new Set(enKeys);
    const own = keys(strings).filter((key) => key !== '');
    expect(own.filter((key) => !english.has(key))).toEqual([]);
    const mismatched = own.filter((key) => {
      const source = lookup(en, key);
      const text = lookup(strings, key);
      return (
        typeof source === 'string' &&
        typeof text === 'string' &&
        placeholders(source).join() !== placeholders(text).join()
      );
    });
    expect(mismatched).toEqual([]);
  });
});
