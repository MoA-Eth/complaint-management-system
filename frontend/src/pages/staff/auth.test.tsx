import { screen, within } from '@testing-library/react';
import { safeNext } from '@/pages/staff/LoginPage';
import {
  admin,
  mockApi,
  teamLead,
  ok,
  renderRoute,
  sentBody,
  sentHeaders,
  signedOut,
} from '@/test/render';

const dashboard = {
  totals: {
    all: 0,
    open: 0,
    receivedToday: 0,
    receivedLast7Days: 0,
    anonymous: 0,
    overdue: 0,
    closed: 0,
    escalated: 0,
    appealed: 0,
    dueSoon: 0,
  },
  sla: { met: 0, missed: 0, compliance: null },
  perMonth: [],
  byPriority: [],
  byStatus: [],
  byChannel: [],
  byKind: [],
  byTipType: [],
  byWorkUnit: [],
  receivedPerDay: [],
  satisfaction: { average: null, count: 0, byRating: [] },
  generatedAt: '2026-12-19T06:00:00.000Z',
};

describe('staff sign-in', () => {
  it('signs in, proves the request came from the app, and returns to the page asked for', async () => {
    let signedIn = false;
    const fetchMock = mockApi({
      'GET /api/auth/me': () => (signedIn ? ok(teamLead)() : signedOut()),
      'POST /api/auth/login': () => {
        signedIn = true;
        return ok(teamLead)();
      },
      'GET /api/staff/complaints': ok({ items: [], total: 0, page: 1, pageSize: 25 }),
      'GET /api/public/categories': ok([]),
    });
    const { user, router } = renderRoute('/login?next=%2Fcomplaints');

    await user.type(await screen.findByLabelText('Email address'), 'teamlead@moa.test');
    await user.type(screen.getByLabelText('Password'), 'green fields of teff');
    await user.click(screen.getByRole('button', { name: 'Sign in' }));

    expect(await screen.findByRole('heading', { name: 'Case queue' })).toBeInTheDocument();
    expect(router.state.location.pathname).toBe('/complaints');
    expect(sentBody(fetchMock, 1)).toEqual({
      email: 'teamlead@moa.test',
      password: 'green fields of teff',
    });
    expect(sentHeaders(fetchMock, '/api/auth/login').get('X-CMS-CSRF')).toBe('1');
  });

  it('says when the email or password is wrong, and clears the password', async () => {
    mockApi({
      'GET /api/auth/me': signedOut,
      'POST /api/auth/login': () => ({
        status: 401,
        body: { code: 'INVALID_CREDENTIALS', message: 'x' },
      }),
    });
    const { user } = renderRoute('/login');
    await user.type(await screen.findByLabelText('Email address'), 'teamlead@moa.test');
    await user.type(screen.getByLabelText('Password'), 'wrong password');
    await user.click(screen.getByRole('button', { name: 'Sign in' }));

    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent('The email address or password is not correct.');
    expect(screen.getByLabelText('Password')).toHaveValue('');
  });

  it('can show the password while typing it', async () => {
    mockApi({ 'GET /api/auth/me': signedOut });
    const { user } = renderRoute('/login');
    const password = await screen.findByLabelText('Password');
    await user.type(password, 'green fields');
    expect(password).toHaveAttribute('type', 'password');

    await user.click(screen.getByRole('checkbox', { name: 'Show password' }));
    expect(password).toHaveAttribute('type', 'text');
    expect(password).toHaveValue('green fields');
    await user.click(screen.getByRole('checkbox', { name: 'Show password' }));
    expect(password).toHaveAttribute('type', 'password');
  });

  it('checks the fields before sending anything', async () => {
    const fetchMock = mockApi({ 'GET /api/auth/me': signedOut });
    const { user } = renderRoute('/login');
    await user.click(await screen.findByRole('button', { name: 'Sign in' }));
    const email = await screen.findByRole('textbox', { name: 'Email address' });
    expect(email).toHaveFocus();
    expect(email).toHaveAccessibleDescription(/Enter your email address/);
    expect(screen.getByText('Enter your password')).toBeVisible();
    expect(fetchMock).toHaveBeenCalledTimes(1); // only /auth/me
  });

  it('only returns to pages inside the staff workspace', () => {
    expect(safeNext('/complaints?q=1')).toBe('/complaints?q=1');
    expect(safeNext('https://evil.example')).toBe('/dashboard');
    expect(safeNext('//evil.example/app')).toBe('/dashboard');
    expect(safeNext('/complaints/new')).toBe('/dashboard');
    expect(safeNext('/login')).toBe('/dashboard');
    expect(safeNext(null)).toBe('/dashboard');
  });
});

describe('temporary passwords', () => {
  const pending = { ...teamLead, user: { ...teamLead.user, mustChangePassword: true } };

  it('sends a user with a temporary password to choose their own first', async () => {
    let me = pending;
    const fetchMock = mockApi({
      'GET /api/auth/me': () => ok(me)(),
      'POST /api/auth/change-password': () => {
        me = teamLead;
        return ok(teamLead)();
      },
      'GET /api/staff/dashboard': ok(dashboard),
    });
    const { user, router } = renderRoute('/dashboard');

    expect(
      await screen.findByRole('heading', { name: 'Choose your own password' }),
    ).toBeInTheDocument();
    expect(router.state.location.pathname).toBe('/change-password');

    await user.type(screen.getByLabelText('Temporary password'), 'kR7m-X4pQ-2sNa-Hb9c');
    await user.type(screen.getByLabelText('New password'), 'green fields of teff');
    await user.type(screen.getByLabelText('Type the new password again'), 'green fields of tef');
    await user.click(screen.getByRole('button', { name: 'Save password' }));
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'The two new passwords do not match',
    );

    await user.type(screen.getByLabelText('Type the new password again'), 'f');
    await user.click(screen.getByRole('button', { name: 'Save password' }));

    expect(
      await screen.findByRole('heading', { name: 'EthicsPoint report overview' }),
    ).toBeInTheDocument();
    expect(screen.getByText(/Your password is set/)).toBeInTheDocument();
    expect(sentBody(fetchMock, 1)).toEqual({
      currentPassword: 'kR7m-X4pQ-2sNa-Hb9c',
      newPassword: 'green fields of teff',
    });
  });

  it('shows the reason the server gives for refusing a new password', async () => {
    mockApi({
      'GET /api/auth/me': ok(pending),
      'POST /api/auth/change-password': () => ({
        status: 400,
        body: {
          code: 'VALIDATION_FAILED',
          errors: { newPassword: ['Do not use your email address in your password'] },
        },
      }),
    });
    const { user } = renderRoute('/change-password');
    await user.type(await screen.findByLabelText('Temporary password'), 'temp-pass-1234');
    await user.type(screen.getByLabelText('New password'), 'teamlead@moa.test1');
    await user.type(screen.getByLabelText('Type the new password again'), 'teamlead@moa.test1');
    await user.click(screen.getByRole('button', { name: 'Save password' }));
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Do not use your email address in your password',
    );
  });
});

describe('side menu and roles', () => {
  it('shows team leads their work only', async () => {
    mockApi({ 'GET /api/auth/me': ok(teamLead), 'GET /api/staff/dashboard': ok(dashboard) });
    renderRoute('/dashboard');
    const nav = await screen.findAllByRole('navigation', { name: 'Staff menu' });
    const menu = within(nav[0]);
    expect(menu.getByRole('link', { name: 'Dashboard' })).toHaveAttribute('aria-current', 'page');
    expect(menu.getByRole('link', { name: 'EthicsPoint management' })).toBeInTheDocument();
    expect(menu.queryByRole('link', { name: 'Audit log' })).not.toBeInTheDocument();
    expect(menu.queryByRole('link', { name: 'Settings' })).not.toBeInTheDocument();
    expect(screen.getAllByText('Hanna Bekele')[0]).toBeInTheDocument();
  });

  it('shows administrators the administration section, with Settings folded', async () => {
    mockApi({ 'GET /api/auth/me': ok(admin), 'GET /api/staff/dashboard': ok(dashboard) });
    const { user } = renderRoute('/dashboard');
    const nav = await screen.findAllByRole('navigation', { name: 'Staff menu' });
    const menu = within(nav[0]);
    expect(menu.getByRole('link', { name: 'Audit log' })).toBeInTheDocument();
    expect(menu.getByRole('link', { name: 'Settings' })).toBeInTheDocument();

    // The Settings pages are folded until opened with the chevron.
    const chevron = menu.getByRole('button', { name: 'Settings pages' });
    expect(chevron).toHaveAttribute('aria-expanded', 'false');
    expect(menu.queryByRole('link', { name: 'Users and roles' })).not.toBeInTheDocument();
    await user.click(chevron);
    expect(chevron).toHaveAttribute('aria-expanded', 'true');
    for (const name of ['Users and roles', 'EthicsPoint categories']) {
      expect(menu.getByRole('link', { name })).toBeInTheDocument();
    }
    await user.click(chevron);
    expect(menu.queryByRole('link', { name: 'Users and roles' })).not.toBeInTheDocument();
  });

  it('opens the Settings pages in the menu while on one of them', async () => {
    mockApi({ 'GET /api/auth/me': ok(admin), 'GET /api/staff/categories': ok([]) });
    renderRoute('/settings/categories');
    const nav = await screen.findAllByRole('navigation', { name: 'Staff menu' });
    const menu = within(nav[0]);
    expect(menu.getByRole('button', { name: 'Settings pages' })).toHaveAttribute(
      'aria-expanded',
      'true',
    );
    expect(menu.getByRole('link', { name: 'EthicsPoint categories' })).toHaveAttribute(
      'aria-current',
      'page',
    );
  });

  it('explains, rather than fails, when a team lead opens an administrator page', async () => {
    mockApi({ 'GET /api/auth/me': ok(teamLead) });
    renderRoute('/settings/users');
    expect(
      await screen.findByRole('heading', { name: 'You do not have access to this page' }),
    ).toBeInTheDocument();
  });

  it('signs out and returns to the sign-in page', async () => {
    let signedIn = true;
    mockApi({
      'GET /api/auth/me': () => (signedIn ? ok(teamLead)() : signedOut()),
      'GET /api/staff/dashboard': ok(dashboard),
      'POST /api/auth/logout': () => {
        signedIn = false;
        return { status: 204, body: null };
      },
    });
    const { user, router } = renderRoute('/dashboard');
    // Sign out is in the account menu at the foot of the side menu.
    await user.click(await screen.findByRole('button', { name: 'Account: Hanna Bekele' }));
    const menu = await screen.findByRole('menu', { name: 'Account: Hanna Bekele' });
    expect(screen.getByText('teamlead@moa.test')).toBeInTheDocument();
    await user.click(within(menu).getByRole('menuitem', { name: 'Sign out' }));
    expect(await screen.findByRole('heading', { name: 'Sign in' })).toBeInTheDocument();
    expect(router.state.location.pathname).toBe('/login');
  });

  it('goes to sign-in when the session ends while working', async () => {
    mockApi({
      'GET /api/auth/me': ok(teamLead),
      'GET /api/staff/dashboard': signedOut,
    });
    renderRoute('/dashboard');
    expect(await screen.findByRole('heading', { name: 'Sign in' })).toBeInTheDocument();
  });
});
