import { randomBytes, randomInt, scrypt, timingSafeEqual, type ScryptOptions } from 'node:crypto';

/**
 * The one private code a complainant uses to track a complaint without logging in (BRD section 8,
 * anonymous tracking). Shown once at submission; only a hash is stored.
 *
 * 12 characters from a 31-letter alphabet without look-alikes (0/O, 1/I/L), shown as
 * "ABCD-K7MX-4P2R". The first 4 are stored in clear as a lookup key, to find the report from the
 * code alone; the other 8 are secret and give ~8.5 x 10^11 combinations per report. Guessing is
 * further limited by per-complaint lockout and per-IP rate limits.
 */
const ALPHABET = '23456789ABCDEFGHJKMNPQRSTUVWXYZ';
export const TRACKING_CODE_LENGTH = 12;
const LOOKUP_LENGTH = 4;

const SCRYPT: ScryptOptions & { keylen: number } = { N: 16_384, r: 8, p: 1, keylen: 32 };

function scryptAsync(password: string, salt: Buffer, keylen: number, options: ScryptOptions) {
  return new Promise<Buffer>((resolve, reject) => {
    scrypt(password, salt, keylen, options, (error, key) => (error ? reject(error) : resolve(key)));
  });
}

/** A new code formatted for display, e.g. "ABCD-K7MX-4P2R". */
export function generateTrackingCode(): string {
  let code = '';
  for (let i = 0; i < TRACKING_CODE_LENGTH; i++) code += ALPHABET[randomInt(ALPHABET.length)];
  return `${code.slice(0, 4)}-${code.slice(4, 8)}-${code.slice(8)}`;
}

/** Uppercases and drops separators, so "abcd k7mx 4p2r" and "ABCD-K7MX-4P2R" match. */
export function normalizeTrackingCode(input: string): string {
  return input.toUpperCase().replace(/[^0-9A-Z]/g, '');
}

/** The stored, non-secret part of a code that finds its report; null if it is not a full code. */
export function trackingLookup(code: string): string | null {
  const normalized = normalizeTrackingCode(code);
  return normalized.length === TRACKING_CODE_LENGTH ? normalized.slice(0, LOOKUP_LENGTH) : null;
}

export async function hashTrackingCode(code: string): Promise<string> {
  const salt = randomBytes(16);
  const { N, r, p, keylen } = SCRYPT;
  const key = await scryptAsync(normalizeTrackingCode(code), salt, keylen, { N, r, p });
  return ['scrypt', N, r, p, salt.toString('base64'), key.toString('base64')].join('$');
}

export async function verifyTrackingCode(code: string, stored: string): Promise<boolean> {
  const [algorithm, n, r, p, salt, expected] = stored.split('$');
  if (algorithm !== 'scrypt' || !salt || !expected) return false;
  const expectedKey = Buffer.from(expected, 'base64');
  const key = await scryptAsync(
    normalizeTrackingCode(code),
    Buffer.from(salt, 'base64'),
    expectedKey.length,
    { N: Number(n), r: Number(r), p: Number(p) },
  );
  return timingSafeEqual(key, expectedKey);
}

/**
 * A valid hash of a random code, used when the reference number does not exist so that a
 * failed lookup takes as long as a wrong code and does not reveal which part was wrong.
 */
export const DUMMY_TRACKING_HASH = await hashTrackingCode(generateTrackingCode());
