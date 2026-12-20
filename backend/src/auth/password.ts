import { argon2, randomBytes, randomInt, timingSafeEqual } from 'node:crypto';

/**
 * Staff passwords: argon2id from node:crypto (no native add-on), at the OWASP minimum
 * recommendation of 19 MiB memory, 2 passes, 1 lane. Takes about 30-40 ms per check.
 */
const PARAMS = { memory: 19_456, passes: 2, parallelism: 1, tagLength: 32 } as const;

export const PASSWORD_MIN_LENGTH = 12;
export const PASSWORD_MAX_LENGTH = 128;

function derive(
  password: string,
  nonce: Buffer,
  params: { memory: number; passes: number; parallelism: number; tagLength: number },
) {
  return new Promise<Buffer>((resolve, reject) => {
    argon2('argon2id', { message: password.normalize('NFC'), nonce, ...params }, (error, key) =>
      error ? reject(error) : resolve(key),
    );
  });
}

/** "argon2id$m=19456,t=2,p=1$<salt>$<hash>" (base64). */
export async function hashPassword(password: string): Promise<string> {
  const salt = randomBytes(16);
  const key = await derive(password, salt, PARAMS);
  const { memory: m, passes: t, parallelism: p } = PARAMS;
  return ['argon2id', `m=${m},t=${t},p=${p}`, salt.toString('base64'), key.toString('base64')].join(
    '$',
  );
}

export async function verifyPassword(password: string, stored: string): Promise<boolean> {
  const [algorithm, params, salt, expected] = stored.split('$');
  if (algorithm !== 'argon2id' || !params || !salt || !expected) return false;
  const values = Object.fromEntries(
    params.split(',').map((pair) => {
      const [name, value] = pair.split('=');
      return [name, Number(value)];
    }),
  );
  const { m, t, p } = values;
  if (!Number.isInteger(m) || !Number.isInteger(t) || !Number.isInteger(p)) return false;
  const expectedKey = Buffer.from(expected, 'base64');
  const key = await derive(password, Buffer.from(salt, 'base64'), {
    memory: m,
    passes: t,
    parallelism: p,
    tagLength: expectedKey.length,
  });
  return timingSafeEqual(key, expectedKey);
}

/**
 * A valid hash of a random password. Checked against when the email is unknown, so a failed
 * sign-in takes as long whether or not the account exists.
 */
export const DUMMY_PASSWORD_HASH = await hashPassword(randomBytes(16).toString('hex'));

const ALPHABET = '23456789ABCDEFGHJKMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz';

/** One-time password an administrator hands to a user, e.g. "kR7m-X4pQ-2sNa-Hb9c". */
export function generateTemporaryPassword(): string {
  const groups: string[] = [];
  for (let g = 0; g < 4; g++) {
    let group = '';
    for (let i = 0; i < 4; i++) group += ALPHABET[randomInt(ALPHABET.length)];
    groups.push(group);
  }
  return groups.join('-');
}

// The most common long passwords; a full breached-password check can come with AD/OIDC.
const COMMON = new Set([
  'password1234',
  'password12345',
  'password123456',
  '123456789012',
  '1234567890123',
  'qwertyuiop12',
  'qwerty123456',
  'administrator',
  'welcome12345',
  'changeme1234',
  'letmein12345',
  'iloveyou1234',
]);

/**
 * Problems with a new password, as messages for the form. Length matters most (NIST SP 800-63B),
 * so there are no rules about character classes.
 */
const graphemes = new Intl.Segmenter();

export function passwordProblems(
  password: string,
  email: string,
  minLength = PASSWORD_MIN_LENGTH,
): string[] {
  // Count what people see as characters, so an Amharic or emoji password is measured fairly.
  const length = Array.from(graphemes.segment(password)).length;
  if (length < Math.max(minLength, PASSWORD_MIN_LENGTH)) {
    return [`Use at least ${Math.max(minLength, PASSWORD_MIN_LENGTH)} characters`];
  }
  if (length > PASSWORD_MAX_LENGTH) {
    return [`Use ${PASSWORD_MAX_LENGTH} characters or fewer`];
  }
  const lower = password.toLowerCase();
  const localPart = email.toLowerCase().split('@')[0] ?? '';
  if (lower === email.toLowerCase() || (localPart.length >= 4 && lower.includes(localPart))) {
    return ['Do not use your email address in your password'];
  }
  if (COMMON.has(lower) || /^(.)\1+$/.test(password)) {
    return ['This password is too easy to guess. Choose another one'];
  }
  return [];
}
