import { createHash, randomBytes } from 'node:crypto';
import type { Request } from 'express';

export const SESSION_COOKIE = 'cms_session';

/**
 * Header the web app sends on every staff request that changes data. Browsers do not let
 * another site add a custom header to a cross-origin request without CORS (which the API does
 * not allow), so together with SameSite=Strict cookies this blocks cross-site request forgery.
 */
export const CSRF_HEADER = 'x-cms-csrf';

/** 256 random bits, URL-safe. Only the browser ever has this value. */
export function generateSessionToken(): string {
  return randomBytes(32).toString('base64url');
}

/** What the database stores and looks sessions up by. */
export function hashSessionToken(token: string): string {
  return createHash('sha256').update(token).digest('hex');
}

/** Reads one cookie from the request without a cookie-parsing middleware. */
export function readCookie(req: Pick<Request, 'headers'>, name: string): string | undefined {
  const header = req.headers.cookie;
  if (!header) return undefined;
  for (const part of header.split(';')) {
    const index = part.indexOf('=');
    if (index === -1) continue;
    if (part.slice(0, index).trim() !== name) continue;
    const value = part.slice(index + 1).trim();
    try {
      return decodeURIComponent(value);
    } catch {
      return undefined;
    }
  }
  return undefined;
}

export function hasCsrfHeader(req: Request): boolean {
  return req.headers[CSRF_HEADER] === '1';
}
