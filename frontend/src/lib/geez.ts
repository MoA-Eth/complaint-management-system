/**
 * Phonetic typing in Ge'ez letters (Amharic, Tigrinya): Latin keys become syllables as they are
 * typed, so "selam" gives ሰላም. A consonant on its own gives its sixth form (ስ); a vowel after it
 * changes that letter: e ሰ, u ሱ, i ሲ, a ሳ, ie or E ሴ, o ሶ, and wa ሷ. A vowel with no consonant
 * before it gives the አ row. Anything else (digits, spaces, punctuation, Ge'ez typed on an Ethiopic
 * keyboard) is left as it is.
 */

/** Each consonant key and the first form (ä) of its row. */
const CONSONANTS: Record<string, number> = {
  h: 0x1200,
  l: 0x1208,
  H: 0x1210,
  m: 0x1218,
  r: 0x1228,
  s: 0x1230,
  x: 0x1238, // ሸ, also typed "sh"
  q: 0x1240,
  Q: 0x1250, // ቐ (Tigrinya)
  b: 0x1260,
  v: 0x1268,
  t: 0x1270,
  c: 0x1278, // ቸ, also typed "ch"
  n: 0x1290,
  N: 0x1298, // ኘ, also typed "ny"
  k: 0x12a8,
  K: 0x12b8,
  w: 0x12c8,
  z: 0x12d8,
  Z: 0x12e0, // ዠ, also typed "zh"
  y: 0x12e8,
  d: 0x12f0,
  j: 0x1300,
  g: 0x1308,
  T: 0x1320,
  C: 0x1328,
  P: 0x1330,
  S: 0x1338, // ጸ, also typed "ts"
  f: 0x1348,
  p: 0x1350,
};

/** Rows that have a "wa" form in the eighth place. */
const HAS_WA = new Set([
  'l',
  'H',
  'm',
  'r',
  's',
  'x',
  'b',
  'v',
  't',
  'c',
  'n',
  'N',
  'z',
  'Z',
  'd',
  'j',
  'T',
  'C',
  'P',
  'S',
  'f',
  'p',
]);

/** Two keys that make one consonant: the first key's sixth form, then the second key. */
const DIGRAPHS: Record<string, string> = { sh: 'x', ch: 'c', ny: 'N', zh: 'Z', ts: 'S' };

const SIXTH = 5;
const VOWEL_ORDER: Record<string, number> = { e: 0, u: 1, i: 2, a: 3, E: 4, o: 6 };
/** The አ row, for a vowel with no consonant before it. */
const GLOTTAL = 0x12a0;

/** A letter this typing made: which key's row it is in, and which form. */
const LETTERS = new Map<string, { key: string; order: number }>();
for (const [key, base] of Object.entries(CONSONANTS)) {
  for (let order = 0; order < 8; order += 1) {
    if (order === 7 && !HAS_WA.has(key)) continue;
    LETTERS.set(String.fromCodePoint(base + order), { key, order });
  }
}
const GLOTTALS = new Map<string, number>();
for (let order = 0; order < 8; order += 1)
  GLOTTALS.set(String.fromCodePoint(GLOTTAL + order), order);

const form = (key: string, order: number) => String.fromCodePoint(CONSONANTS[key] + order);

/** The key a typed character stands for: uppercase only where it names its own letter. */
function keyFor(ch: string): string | null {
  if (ch in CONSONANTS || ch in VOWEL_ORDER) return ch;
  const lower = ch.toLowerCase();
  if (lower in CONSONANTS || lower in VOWEL_ORDER) return lower;
  return null;
}

/** The text before the caret after typing one character. */
export function typeGeez(before: string, ch: string): string {
  const key = keyFor(ch);
  if (!key) return before + ch;
  const last = before.slice(-1);
  const head = before.slice(0, -1);
  const letter = LETTERS.get(last);

  if (key in VOWEL_ORDER) {
    // "wa": the consonant before ው takes its wa form (ስ + ው + a -> ሷ).
    if (key === 'a' && letter?.key === 'w' && letter.order === SIXTH) {
      const previous = LETTERS.get(head.slice(-1));
      if (previous && previous.order === SIXTH && HAS_WA.has(previous.key)) {
        return head.slice(0, -1) + form(previous.key, 7);
      }
    }
    if (letter && letter.order === SIXTH) return head + form(letter.key, VOWEL_ORDER[key]);
    // "ie": ሲ + e -> ሴ, and ኢ + e -> ኤ.
    if (key === 'e' && letter?.order === 2) return head + form(letter.key, 4);
    if (key === 'e' && GLOTTALS.get(last) === 2) return head + String.fromCodePoint(GLOTTAL + 4);
    // A vowel on its own: a አ, u ኡ, i ኢ, E ኤ, o ኦ, e እ.
    const order = key === 'e' ? SIXTH : key === 'a' ? 0 : VOWEL_ORDER[key];
    return before + String.fromCodePoint(GLOTTAL + order);
  }

  if (letter && letter.order === SIXTH) {
    const pair = DIGRAPHS[letter.key + key];
    if (pair) return head + form(pair, SIXTH);
  }
  return before + form(key, SIXTH);
}
