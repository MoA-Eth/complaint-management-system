import { isRecord } from '@/lib/guards';

/** Error from the API, with the field messages of a 400 response when there are any. */
export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly code: string | undefined,
    message: string,
    readonly fieldErrors: Record<string, string[]> = {},
    readonly body: Record<string, unknown> = {},
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

/** The request never reached the API (offline, DNS, proxy down). */
export class NetworkError extends Error {
  constructor() {
    super('Network request failed');
    this.name = 'NetworkError';
  }
}

function isFieldErrors(value: unknown): value is Record<string, string[]> {
  return (
    isRecord(value) &&
    Object.values(value).every((v) => Array.isArray(v) && v.every((m) => typeof m === 'string'))
  );
}

async function request<T>(method: 'GET' | 'POST', path: string, body?: unknown): Promise<T> {
  let res: Response;
  try {
    res = await fetch(`/api${path}`, {
      method,
      headers:
        body === undefined
          ? { Accept: 'application/json' }
          : {
              Accept: 'application/json',
              'Content-Type': 'application/json',
            },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  } catch {
    throw new NetworkError();
  }

  const data: unknown = await res.json().catch(() => undefined);
  // Our own API's documented contract; the shared types live in ./complaints.ts.
  // oxlint-disable-next-line typescript/no-unsafe-type-assertion
  if (res.ok) return data as T;

  const payload = isRecord(data) ? data : {};
  const message = typeof payload.message === 'string' ? payload.message : res.statusText;
  const code = typeof payload.code === 'string' ? payload.code : undefined;
  const errors = isFieldErrors(payload.errors) ? payload.errors : {};
  throw new ApiError(res.status, code, message, errors, payload);
}

export const api = {
  get: <T>(path: string) => request<T>('GET', path),
  post: <T>(path: string, body: unknown) => request<T>('POST', path, body),
};
