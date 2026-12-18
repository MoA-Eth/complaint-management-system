import { render, screen } from '@testing-library/react';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { RouteErrorPage } from '@/pages/RouteErrorPage';
import { routes } from '@/routes';

function renderAt(path: string) {
  render(<RouterProvider router={createMemoryRouter(routes, { initialEntries: [path] })} />);
}

describe('routes', () => {
  it('shows the public portal at /', () => {
    renderAt('/');
    expect(
      screen.getByRole('heading', { name: 'Submit and track complaints' }),
    ).toBeInTheDocument();
  });

  it('shows the staff workspace at /app', () => {
    renderAt('/app');
    expect(screen.getByRole('heading', { name: 'Staff workspace' })).toBeInTheDocument();
  });

  it('shows not found for unknown paths', () => {
    renderAt('/nowhere');
    expect(screen.getByRole('heading', { name: 'Page not found' })).toBeInTheDocument();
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
    expect(screen.getByRole('heading', { name: 'Something went wrong' })).toBeInTheDocument();
  });
});
