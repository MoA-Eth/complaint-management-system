import { render, screen } from '@testing-library/react';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { RouteErrorPage } from '@/pages/RouteErrorPage';
import { mockApi, renderRoute, signedOut } from '@/test/render';

describe('routes', () => {
  it('shows the public start page at /', () => {
    renderRoute('/');
    expect(
      screen.getByRole('heading', {
        level: 1,
        name: 'Make a complaint to the Ministry of Agriculture',
      }),
    ).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Start a complaint/ })).toHaveAttribute(
      'href',
      '/complaints/new',
    );
    expect(screen.getByRole('link', { name: 'Check the status of a complaint' })).toHaveAttribute(
      'href',
      '/complaints/track',
    );
  });

  it('asks for sign-in at /app when nobody is signed in', async () => {
    mockApi({ 'GET /api/auth/me': signedOut });
    const { router } = renderRoute('/app/complaints?status=SUBMITTED');
    expect(await screen.findByRole('heading', { name: 'Sign in' })).toBeInTheDocument();
    expect(router.state.location.pathname).toBe('/app/login');
    expect(router.state.location.search).toBe(
      `?next=${encodeURIComponent('/app/complaints?status=SUBMITTED')}`,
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
