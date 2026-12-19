import {
  generateTemporaryPassword,
  hashPassword,
  passwordProblems,
  verifyPassword,
} from './password.js';

describe('staff passwords', () => {
  it('hashes with argon2id and a random salt, and verifies only the right password', async () => {
    const first = await hashPassword('correct horse battery');
    const second = await hashPassword('correct horse battery');
    expect(first).toMatch(/^argon2id\$m=19456,t=2,p=1\$[A-Za-z0-9+/=]+\$[A-Za-z0-9+/=]+$/);
    expect(first).not.toBe(second);
    await expect(verifyPassword('correct horse battery', first)).resolves.toBe(true);
    await expect(verifyPassword('correct horse batterY', first)).resolves.toBe(false);
  });

  it('treats differently composed but identical Unicode text as the same password', async () => {
    const stored = await hashPassword('café au lait 2026');
    await expect(verifyPassword('café au lait 2026', stored)).resolves.toBe(true);
  });

  it('rejects malformed stored hashes instead of throwing', async () => {
    await expect(verifyPassword('x', 'scrypt$1$2$3')).resolves.toBe(false);
    await expect(verifyPassword('x', 'argon2id$m=a,t=2,p=1$c2FsdA==$aGFzaA==')).resolves.toBe(
      false,
    );
    await expect(verifyPassword('x', '')).resolves.toBe(false);
  });

  it('generates readable temporary passwords that pass the policy', () => {
    const passwords = new Set(Array.from({ length: 50 }, generateTemporaryPassword));
    expect(passwords.size).toBe(50);
    for (const password of passwords) {
      expect(password).toMatch(/^([2-9A-HJ-NP-Za-km-z]{4}-){3}[2-9A-HJ-NP-Za-km-z]{4}$/);
      expect(passwordProblems(password, 'someone@moa.gov.et')).toEqual([]);
    }
  });

  describe('passwordProblems', () => {
    const email = 'abebe.kebede@moa.gov.et';

    it('accepts long passphrases without character-class rules', () => {
      expect(passwordProblems('green fields of teff', email)).toEqual([]);
    });

    it('requires at least 12 characters, counted as people see them', () => {
      expect(passwordProblems('short pass1', email)).toEqual(['Use at least 12 characters']);
      // 12 Ethiopic characters, each one code point.
      expect(passwordProblems('ሰላምሰላምሰላምሰላም', email)).toEqual([]);
    });

    it('rejects overly long passwords', () => {
      expect(passwordProblems('a'.repeat(120) + 'bcdefghij', email)).toEqual([
        'Use 128 characters or fewer',
      ]);
    });

    it('rejects passwords containing the email address', () => {
      expect(passwordProblems('Abebe.Kebede2026!', email)).toEqual([
        'Do not use your email address in your password',
      ]);
    });

    it('rejects common and repeated passwords', () => {
      expect(passwordProblems('Password1234', email)).toHaveLength(1);
      expect(passwordProblems('aaaaaaaaaaaaaa', email)).toHaveLength(1);
    });
  });
});
