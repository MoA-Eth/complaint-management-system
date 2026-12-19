import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { routes } from '@/routes';

/** Renders the real routes at a path, with a fresh query cache and no retries. */
export function renderRoute(path: string, state?: unknown) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  const router = createMemoryRouter(routes, { initialEntries: [{ pathname: path, state }] });
  const user = userEvent.setup();
  const view = render(
    <QueryClientProvider client={queryClient}>
      <RouterProvider router={router} />
    </QueryClientProvider>,
  );
  return { ...view, router, user };
}

type Handler = (body: unknown) => { status: number; body: unknown };

/**
 * Replaces fetch with fixed API responses, keyed by "METHOD /api/path".
 * Returns the mock so tests can inspect the requests that were sent.
 */
export function mockApi(handlers: Record<string, Handler>) {
  const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;
    const key = `${init?.method ?? 'GET'} ${url}`;
    const handler = handlers[key];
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

/** The JSON body of the nth call to the fetch mock. */
export function sentBody(fetchMock: ReturnType<typeof mockApi>, call = 0): unknown {
  const init = fetchMock.mock.calls[call]?.[1];
  return typeof init?.body === 'string' ? JSON.parse(init.body) : undefined;
}

export const categoriesFixture = [
  {
    id: 'cat-service',
    code: 'SERVICE_DELIVERY',
    name: { en: 'Service delivery', am: null },
    children: [
      {
        id: 'sub-delay',
        code: 'SERVICE_DELIVERY.DELAY',
        name: { en: 'Service was delayed', am: null },
        children: [],
      },
      {
        id: 'sub-refused',
        code: 'SERVICE_DELIVERY.REFUSED',
        name: { en: 'Service was refused', am: null },
        children: [],
      },
    ],
  },
  { id: 'cat-other', code: 'OTHER', name: { en: 'Other', am: null }, children: [] },
];
