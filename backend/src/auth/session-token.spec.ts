import type { Request } from 'express';
import { generateSessionToken, hashSessionToken, readCookie } from './session-token.js';

const withCookie = (cookie?: string): Pick<Request, 'headers'> => ({ headers: { cookie } });

describe('session tokens', () => {
  it('are 256-bit URL-safe random values, stored only as a SHA-256 hash', () => {
    const token = generateSessionToken();
    expect(token).toMatch(/^[A-Za-z0-9_-]{43}$/);
    expect(generateSessionToken()).not.toBe(token);
    expect(hashSessionToken(token)).toMatch(/^[0-9a-f]{64}$/);
    expect(hashSessionToken(token)).toBe(hashSessionToken(token));
  });

  it('reads one cookie among several', () => {
    const req = withCookie('theme=dark; cms_session=abc%2D123 ; other=1');
    expect(readCookie(req, 'cms_session')).toBe('abc-123');
    expect(readCookie(req, 'missing')).toBeUndefined();
    expect(readCookie(withCookie(), 'cms_session')).toBeUndefined();
  });

  it('ignores cookies that only share a prefix, and malformed encodings', () => {
    expect(readCookie(withCookie('cms_session_old=x'), 'cms_session')).toBeUndefined();
    expect(readCookie(withCookie('cms_session=%E0%A4%A'), 'cms_session')).toBeUndefined();
  });
});
