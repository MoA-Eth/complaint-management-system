import { render, screen } from '@testing-library/react';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { RouteErrorPage } from '@/pages/RouteErrorPage';
import { ME_KEY } from '@/api/keys';
import { mockApi, ok, teamLead, renderRoute, requestedUrls, signedOut } from '@/test/render';

describe('routes', () => {
  it('shows the public start page at /', () => {
    renderRoute('/');
    expect(
      screen.getByRole('heading', {
        level: 1,
        name: 'EthicsPoint and tip-offs',
      }),
    ).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Submit details to EthicsPoint' })).toHaveAttribute(
      'href',
      '/complaints/new/complaint',
    );
    expect(screen.queryByRole('link', { name: 'Submit a tip-off' })).not.toBeInTheDocument();
    // The public header and footer retain direct links to both report types.
    for (const [name, href] of [
      ['EthicsPoint', '/complaints/new/complaint'],
      ['Tip-off', '/complaints/new/tip'],
    ] as const) {
      const links = screen.getAllByRole('link', { name });
      expect(links.length).toBeGreaterThan(0);
      for (const link of links) expect(link).toHaveAttribute('href', href);
    }
    const trackLinks = screen.getAllByRole('link', {
      name: /Check status|Check my EthicsPoint or tip/,
    });
    expect(trackLinks.length).toBeGreaterThan(0);
    for (const link of trackLinks) expect(link).toHaveAttribute('href', '/complaints/track');
  });

  it('offers staff sign-in on the start page without asking the server who is signed in', () => {
    // The page loads the public list of complaint categories, but never asks who is signed in.
    const api = mockApi({ 'GET /api/public/categories': ok([]) });
    renderRoute('/');
    const staffLinks = screen.getAllByRole('link', { name: 'Sign in' });
    expect(staffLinks).toHaveLength(1);
    for (const link of staffLinks) expect(link).toHaveAttribute('href', '/login');
    expect(requestedUrls(api).filter((url) => url.startsWith('/api/auth'))).toEqual([]);
  });

  it('links signed-in staff straight to their workspace', () => {
    renderRoute('/', undefined, (client) => client.setQueryData(ME_KEY, teamLead));
    expect(screen.getByRole('link', { name: 'Staff workspace' })).toHaveAttribute(
      'href',
      '/dashboard',
    );
  });

  it('asks for sign-in on a staff page when nobody is signed in', async () => {
    mockApi({ 'GET /api/auth/me': signedOut });
    const { router } = renderRoute('/complaints?status=SUBMITTED');
    expect(await screen.findByRole('heading', { name: 'Sign in' })).toBeInTheDocument();
    expect(router.state.location.pathname).toBe('/login');
    expect(router.state.location.search).toBe(
      `?next=${encodeURIComponent('/complaints?status=SUBMITTED')}`,
    );
  });

  it('shows not found, inside the portal layout, for unknown paths', () => {
    renderRoute('/nowhere');
    expect(screen.getByRole('heading', { name: 'Page not found' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Skip to main content' })).toBeInTheDocument();
  });

  it('shows an error page instead of a blank screen when a page crashes', () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    function Broken(): never {
      throw new Error('boom');
    }
    const router = createMemoryRouter([
      { path: '/', element: <Broken />, errorElement: <RouteErrorPage /> },
    ]);
    render(<RouterProvider router={router} />);
    expect(
      screen.getByRole('heading', { name: 'Sorry, there is a problem with the service' }),
    ).toBeInTheDocument();
  });
});
