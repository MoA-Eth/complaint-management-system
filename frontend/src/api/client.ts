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

type Method = 'GET' | 'POST' | 'PATCH';
export type Query = Record<string, string | number | undefined | null>;

/** "/staff/complaints" + { q: 'x', page: 2 } -> "/staff/complaints?q=x&page=2" (empty values left out). */
export function withQuery(path: string, query?: Query): string {
  if (!query) return path;
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(query)) {
    if (value !== undefined && value !== null && value !== '') params.set(key, String(value));
  }
  const search = params.toString();
  return search ? `${path}?${search}` : path;
}

async function request<T>(method: Method, path: string, body?: unknown): Promise<T> {
  const headers: Record<string, string> = { Accept: 'application/json' };
  const isForm = body instanceof FormData;
  // The browser sets the multipart Content-Type (with its boundary) for FormData.
  if (body !== undefined && !isForm) headers['Content-Type'] = 'application/json';
  // Proves the request comes from this app (see CSRF_HEADER in the API). Harmless on GET.
  if (method !== 'GET') headers['X-CMS-CSRF'] = '1';

  let res: Response;
  try {
    res = await fetch(`/api${path}`, {
      method,
      headers,
      credentials: 'same-origin',
      body: body === undefined ? undefined : isForm ? body : JSON.stringify(body),
    });
  } catch {
    throw new NetworkError();
  }

  if (res.status === 204) {
    // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- callers of 204 routes use void
    return undefined as T;
  }
  const data: unknown = await res.json().catch(() => undefined);
  // Our own API's documented contract; the shared types live next to each hook.
  // oxlint-disable-next-line typescript/no-unsafe-type-assertion
  if (res.ok) return data as T;

  const payload = isRecord(data) ? data : {};
  const message = typeof payload.message === 'string' ? payload.message : res.statusText;
  const code = typeof payload.code === 'string' ? payload.code : undefined;
  const errors = isFieldErrors(payload.errors) ? payload.errors : {};
  throw new ApiError(res.status, code, message, errors, payload);
}

export const api = {
  get: <T>(path: string, query?: Query) => request<T>('GET', withQuery(path, query)),
  post: <T>(path: string, body?: unknown) => request<T>('POST', path, body ?? {}),
  patch: <T>(path: string, body: unknown) => request<T>('PATCH', path, body),
  /** multipart/form-data, for requests that carry files. */
  postForm: <T>(path: string, form: FormData) => request<T>('POST', path, form),
};
