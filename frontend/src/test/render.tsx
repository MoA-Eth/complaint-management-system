import { QueryClientProvider, type QueryClient } from '@tanstack/react-query';
import { render } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { createQueryClient } from '@/lib/queryClient';
import { routes } from '@/routes';

/**
 * Renders the real routes at a path ("/complaints?q=x" works), with a fresh query cache that
 * behaves like the app's (session-end handling) but never retries.
 */
/** Renders the app at a path. seed runs before the first render, e.g. to put data in the cache. */
export function renderRoute(
  path: string,
  state?: unknown,
  seed?: (queryClient: QueryClient) => void,
) {
  const queryClient = createQueryClient({
    queries: { retry: false },
    mutations: { retry: false },
  });
  seed?.(queryClient);
  const [pathname = '/', search = ''] = path.split('?');
  const router = createMemoryRouter(routes, {
    initialEntries: [{ pathname, search: search ? `?${search}` : '', state }],
  });
  const user = userEvent.setup();
  const view = render(
    <QueryClientProvider client={queryClient}>
      <RouterProvider router={router} />
    </QueryClientProvider>,
  );
  return { ...view, router, user, queryClient };
}

type Handler = (body: unknown) => { status: number; body: unknown };

/**
 * Replaces fetch with fixed API responses, keyed by "METHOD /api/path" (with or without the
 * query string). Returns the mock so tests can inspect the requests that were sent.
 */
/** Requests every staff page makes in the background (the notification bell). */
const BACKGROUND: Record<string, Handler> = {
  'GET /api/staff/notifications': () => ({ status: 200, body: { items: [], unread: 0 } }),
  'GET /api/public/complaints/upload-limits': () => ({
    status: 200,
    body: {
      files: 5,
      bytes: 10 * 1024 * 1024,
      extensions: ['.pdf', '.jpg', '.jpeg', '.png', '.docx'],
    },
  }),
};

export function mockApi(handlers: Record<string, Handler>) {
  const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;
    const method = init?.method ?? 'GET';
    const key = `${method} ${url}`;
    const handler = handlers[key] ?? handlers[`${method} ${url.split('?')[0]}`] ?? BACKGROUND[key];
    if (!handler) throw new Error(`Unexpected request: ${key}`);
    const requestBody: unknown = typeof init?.body === 'string' ? JSON.parse(init.body) : undefined;
    const { status, body } = handler(requestBody);
    return new Response(JSON.stringify(body), {
      status,
      headers: { 'Content-Type': 'application/json' },
    });
  });
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
}

/** The URLs requested so far, e.g. ["/api/auth/me", "/api/staff/complaints?q=x"]. */
export function requestedUrls(fetchMock: ReturnType<typeof mockApi>): string[] {
  return fetchMock.mock.calls.map(([input]) =>
    typeof input === 'string' ? input : input instanceof URL ? input.href : input.url,
  );
}

/** The headers sent with the request to a URL (first match). */
export function sentHeaders(fetchMock: ReturnType<typeof mockApi>, url: string) {
  const call = fetchMock.mock.calls.find(([input]) => input === url);
  return new Headers(call?.[1]?.headers);
}

/** What each role may do before an administrator changes anything (as the API seeds it). */
export const DEFAULT_PERMISSIONS: Record<string, string[]> = {
  TEAM_LEAD: [
    'VIEW_DASHBOARD',
    'VIEW_REPORTS',
    'READ_ALL_CASES',
    'SEE_REPORTER_IDENTITY',
    'ADD_NOTES',
  ],
  CASE_OFFICER: ['SEE_REPORTER_IDENTITY', 'ADD_NOTES', 'JOIN_COMMITTEE', 'RECORD_PAPER_DECISION'],
  AUDITOR: [
    'VIEW_DASHBOARD',
    'VIEW_REPORTS',
    'VIEW_AUDIT_LOG',
    'READ_ALL_CASES',
    'JOIN_COMMITTEE',
    'RECORD_PAPER_DECISION',
  ],
  SENIOR_MANAGER: [
    'VIEW_DASHBOARD',
    'VIEW_REPORTS',
    'READ_ALL_CASES',
    'SEE_REPORTER_IDENTITY',
    'ADD_NOTES',
    'AWAITING_DECISION_MENU',
  ],
  LAWYER: ['SEE_REPORTER_IDENTITY', 'ADD_NOTES', 'JOIN_COMMITTEE'],
  ADMIN: [
    'VIEW_DASHBOARD',
    'VIEW_REPORTS',
    'VIEW_AUDIT_LOG',
    'READ_ALL_CASES',
    'SEE_REPORTER_IDENTITY',
    'ADD_NOTES',
  ],
};

export const teamLead = {
  user: {
    id: 'u-team-lead',
    email: 'teamlead@moa.test',
    fullName: 'Hanna Bekele',
    role: 'TEAM_LEAD',
    permissions: DEFAULT_PERMISSIONS.TEAM_LEAD,
    workUnitId: null,
    mustChangePassword: false,
  },
  sessionExpiresAt: '2026-12-19T18:00:00.000Z',
};

export const admin = {
  user: {
    ...teamLead.user,
    id: 'u-admin',
    email: 'admin@moa.test',
    fullName: 'Dawit Alemu',
    role: 'ADMIN',
    permissions: DEFAULT_PERMISSIONS.ADMIN,
  },
  sessionExpiresAt: teamLead.sessionExpiresAt,
};

export const ok = (body: unknown) => () => ({ status: 200, body });
export const signedOut = () => ({
  status: 401,
  body: { statusCode: 401, code: 'UNAUTHENTICATED', message: 'Sign in to continue.' },
});

/** The JSON body of the nth call to the fetch mock. */
export function sentBody(fetchMock: ReturnType<typeof mockApi>, call = 0): unknown {
  const init = fetchMock.mock.calls[call]?.[1];
  return typeof init?.body === 'string' ? JSON.parse(init.body) : undefined;
}

/** The complaint answers and file names of the nth call, when it was sent as multipart. */
export function sentReport(fetchMock: ReturnType<typeof mockApi>, call = 0) {
  const body = fetchMock.mock.calls[call]?.[1]?.body;
  if (!(body instanceof FormData)) return undefined;
  const report = body.get('report');
  return {
    report: typeof report === 'string' ? (JSON.parse(report) as unknown) : undefined,
    files: body.getAll('files').map((file) => (file instanceof File ? file.name : file)),
  };
}

/** Kinds of wrongdoing, as the public API lists them. */
export const categoriesFixture = [
  {
    id: 'tip-embezzlement',
    code: 'TIP.EMBEZZLEMENT',
    name: { en: 'Embezzlement or misappropriation of money or property', am: null },
    children: [],
  },
  {
    id: 'tip-bribery',
    code: 'TIP.BRIBERY',
    name: { en: 'Asking for or accepting a bribe', am: 'ጉቦ መጠየቅ ወይም መቀበል' },
    children: [],
  },
];

export const workUnitsFixture = [
  {
    id: 'wu-finance',
    code: 'FINANCE_PROCUREMENT',
    name: { en: 'Finance and Procurement', am: null },
  },
  { id: 'wu-hr', code: 'HUMAN_RESOURCES', name: { en: 'Human Resources', am: null } },
  { id: 'wu-not-sure', code: 'NOT_SURE', name: { en: 'Not sure / other', am: null } },
];
