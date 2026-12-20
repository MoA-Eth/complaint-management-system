import { screen, waitFor, within } from '@testing-library/react';
import { admin, mockApi, ok, renderRoute, sentBody, sentHeaders, signedOut } from '@/test/render';

const REQUESTS = 'GET /api/staff/users?status=reset_requested&pageSize=1';

const asked = {
  id: 'u-sara',
  email: 'sara@moa.test',
  fullName: 'Sara Bekele',
  role: 'OFFICER',
  isActive: true,
  mustChangePassword: false,
  lockedUntil: null,
  lastLoginAt: '2026-12-10T05:00:00.000Z',
  resetRequestedAt: '2026-12-19T06:30:00.000Z',
  createdAt: '2026-12-01T05:00:00.000Z',
};

describe('forgotten password', () => {
  it('asks the administrators for a new password from the sign-in page', async () => {
    const fetchMock = mockApi({
      'GET /api/auth/me': signedOut,
      'POST /api/auth/forgot-password': () => ({ status: 202, body: undefined }),
    });
    const { user, router } = renderRoute('/app/login');

    await user.click(await screen.findByRole('link', { name: 'Ask for a new one' }));
    await screen.findByRole('heading', { name: 'Forgotten your password?' });
    expect(router.state.location.pathname).toBe('/app/forgot-password');
    await user.click(await screen.findByRole('button', { name: 'Ask for a new password' }));
    expect(screen.getAllByText('Enter your email address, like name@moa.gov.et')[0]).toBeVisible();

    await user.type(screen.getByLabelText('Work email address'), ' sara@moa.test ');
    await user.click(screen.getByRole('button', { name: 'Ask for a new password' }));

    const sent = await screen.findByRole('heading', { name: 'Request sent' });
    await waitFor(() => expect(sent).toHaveFocus());
    expect(screen.getByText(/If sara@moa\.test belongs to a staff account/)).toBeVisible();
    const post = fetchMock.mock.calls.findIndex(([, init]) => init?.method === 'POST');
    expect(sentBody(fetchMock, post)).toEqual({ email: 'sara@moa.test' });
    expect(sentHeaders(fetchMock, '/api/auth/forgot-password').get('X-CMS-CSRF')).toBe('1');
    expect(screen.getByRole('link', { name: 'Back to sign in' })).toHaveAttribute(
      'href',
      '/app/login',
    );
  });

  it('shows administrators who is waiting and asks them to check it is really them', async () => {
    mockApi({
      'GET /api/auth/me': ok(admin),
      [REQUESTS]: ok({ items: [asked], total: 1, page: 1, pageSize: 1 }),
      'GET /api/staff/users': ok({ items: [asked], total: 1, page: 1, pageSize: 25 }),
    });
    const { user, router } = renderRoute('/app/settings/users');

    await screen.findByText('1 person asked for a new password.');
    const menuLink = await screen.findByRole('link', {
      name: 'Users and roles (1 person asked for a new password)',
    });
    expect(menuLink).toHaveAttribute('href', '/app/settings/users');
    expect(screen.getByText('1 person asked for a new password.')).toBeVisible();
    const row = screen.getByRole('row', { name: /Sara Bekele/ });
    expect(within(row).getByText('Asked for a new password')).toBeVisible();

    await user.click(screen.getByRole('button', { name: 'Show them' }));
    expect(router.state.location.search).toContain('status=reset_requested');

    await user.click(within(row).getByRole('button', { name: 'Reset password Sara Bekele' }));
    const dialog = await screen.findByRole('alertdialog');
    expect(within(dialog).getByText(/Anyone can send this request/)).toBeVisible();
  });
});
