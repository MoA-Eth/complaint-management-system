import type { TFunction } from 'i18next';
import { ApiError, NetworkError } from '@/api/client';

/**
 * One plain sentence for a failed request, for a toast or the top of a form. Field messages of a
 * 400 belong next to their fields; this gives the first of them only when a form has no place
 * for it.
 */
export function errorMessage(t: TFunction, error: unknown): string {
  if (error instanceof NetworkError) return t('common.networkError');
  if (!(error instanceof ApiError)) return t('common.serverError');
  if (error.status === 401) return t('staffErrors.signedOut');
  if (error.status === 403) return t('staffErrors.forbiddenAction');
  if (error.status === 404) return t('staffErrors.notFound');
  if (error.status === 409) return t('staffErrors.conflict');
  if (error.status === 429) return t('staffErrors.tooMany');
  if (error.status === 400) {
    const first = Object.values(error.fieldErrors).flat()[0];
    // Our API's 400 messages are written for people (see backend common/validation.ts).
    return first ?? error.message;
  }
  return t('common.serverError');
}

/**
 * Field messages of a 400, keyed by the form's own field ids. Messages for fields the form does
 * not show come back under `rest`, so they are never lost.
 */
export function fieldErrorsFor<K extends string>(
  error: unknown,
  fields: Record<string, K>,
): { byField: Partial<Record<K, string>>; rest: string[] } {
  const byField: Partial<Record<K, string>> = {};
  const rest: string[] = [];
  if (!(error instanceof ApiError)) return { byField, rest };
  for (const [key, messages] of Object.entries(error.fieldErrors)) {
    const message = messages[0];
    if (!message) continue;
    const field = fields[key];
    if (field) byField[field] = message;
    else rest.push(message);
  }
  return { byField, rest };
}
