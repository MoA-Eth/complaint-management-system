import {
  generateTrackingCode,
  hashTrackingCode,
  normalizeTrackingCode,
  verifyTrackingCode,
} from './tracking-code.js';

describe('tracking codes', () => {
  it('are 12 characters in three groups, without look-alike characters', () => {
    for (let i = 0; i < 200; i++) {
      expect(generateTrackingCode()).toMatch(
        /^[2-9A-HJKMNP-Z]{4}-[2-9A-HJKMNP-Z]{4}-[2-9A-HJKMNP-Z]{4}$/,
      );
    }
  });

  it('are not repeated', () => {
    const codes = new Set(Array.from({ length: 1000 }, generateTrackingCode));
    expect(codes.size).toBe(1000);
  });

  it('verify against their hash, ignoring case and separators', async () => {
    const code = generateTrackingCode();
    const hash = await hashTrackingCode(code);
    expect(hash).not.toContain(normalizeTrackingCode(code));
    await expect(verifyTrackingCode(code, hash)).resolves.toBe(true);
    await expect(verifyTrackingCode(code.toLowerCase().replace('-', ' '), hash)).resolves.toBe(
      true,
    );
  });

  it('reject a wrong code or a malformed hash', async () => {
    const hash = await hashTrackingCode('AAAA-BBBB');
    await expect(verifyTrackingCode('AAAA-BBBC', hash)).resolves.toBe(false);
    await expect(verifyTrackingCode('AAAA-BBBB', 'not-a-hash')).resolves.toBe(false);
  });

  it('hash the same code differently each time (random salt)', async () => {
    expect(await hashTrackingCode('AAAA-BBBB')).not.toBe(await hashTrackingCode('AAAA-BBBB'));
  });
});
