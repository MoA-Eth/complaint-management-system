import { screen, within } from '@testing-library/react';
import {
  admin,
  categoriesFixture,
  mockApi,
  officer,
  ok,
  renderRoute,
  requestedUrls,
  sentBody,
} from '@/test/render';

const complaint = {
  id: '0193f0aa-0000-7000-8000-000000000001',
  referenceNumber: 'CMP-2026-00000042',
  subject: 'Fertiliser not delivered to our cooperative',
  status: 'SUBMITTED',
  channel: 'WEB',
  region: 'OROMIA',
  receivedAt: '2026-12-18T07:30:00.000Z',
  isAnonymous: false,
  category: {
    id: 'sub-delay',
    name: { en: 'Service was delayed', am: null },
    isSensitive: true,
    parent: { id: 'cat-service', name: { en: 'Service delivery', am: null } },
  },
};

describe('dashboard', () => {
  it('leads with open complaints and offers the trend as a table', async () => {
    mockApi({
      'GET /api/auth/me': ok(officer),
      'GET /api/staff/dashboard': ok({
        totals: { all: 120, open: 87, receivedToday: 4, receivedLast7Days: 31, anonymous: 30 },
        byStatus: [{ status: 'SUBMITTED', count: 87 }],
        byChannel: [{ channel: 'WEB', count: 120 }],
        byCategory: [
          { categoryId: 'cat-service', name: { en: 'Service delivery', am: null }, count: 70 },
        ],
        byRegion: [{ region: 'OROMIA', count: 50 }],
        receivedPerDay: [
          { date: '2026-12-18', count: 6 },
          { date: '2026-12-19', count: 4 },
        ],
        generatedAt: '2026-12-19T06:00:00.000Z',
      }),
    });
    const { user } = renderRoute('/app');

    const hero = (await screen.findByText('Open complaints')).parentElement;
    expect(within(hero!).getByText('87')).toBeInTheDocument();
    expect(screen.getByText('25% of all')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Service delivery' })).toHaveAttribute(
      'href',
      '/app/complaints?categoryId=cat-service',
    );

    await user.click(screen.getByText('Show the figures as a table'));
    const table = screen.getByRole('table');
    expect(within(table).getByRole('row', { name: 'Friday 18 December 6' })).toBeVisible();
  });
});

describe('complaints inbox', () => {
  it('lists complaints and searches through the URL', async () => {
    const fetchMock = mockApi({
      'GET /api/auth/me': ok(officer),
      'GET /api/public/categories': ok(categoriesFixture),
      'GET /api/staff/complaints': ok({ items: [complaint], total: 1, page: 1, pageSize: 25 }),
    });
    const { user, router } = renderRoute('/app/complaints');

    const table = await screen.findByRole('table');
    const link = within(table).getByRole('link', { name: 'CMP-2026-00000042' });
    expect(link).toHaveAttribute('href', `/app/complaints/${complaint.id}`);
    expect(within(table).getByText('Service delivery: Service was delayed')).toBeInTheDocument();
    expect(within(table).getByText('Sensitive')).toBeInTheDocument();
    expect(screen.getByText('Showing 1 to 1 of 1 complaint')).toBeInTheDocument();

    await user.type(screen.getByRole('searchbox', { name: 'Search' }), 'fertiliser');
    await user.click(screen.getByRole('button', { name: 'Search' }));

    expect(router.state.location.search).toBe('?q=fertiliser');
    await vi.waitFor(() =>
      expect(requestedUrls(fetchMock)).toContain(
        '/api/staff/complaints?q=fertiliser&page=1&pageSize=25',
      ),
    );
    await user.click(screen.getByRole('button', { name: 'Clear search and filters' }));
    expect(router.state.location.search).toBe('');
    expect(screen.getByRole('searchbox', { name: 'Search' })).toHaveValue('');
  });

  it('shows a case with the complainant and its history', async () => {
    mockApi({
      'GET /api/auth/me': ok(officer),
      [`GET /api/staff/complaints/${complaint.id}`]: ok({
        ...complaint,
        description: 'We paid in March and nothing has arrived.',
        locationDetail: 'Adama, Kebele 04',
        relatedOffice: null,
        statusChangedAt: complaint.receivedAt,
        complainant: {
          name: 'Almaz Tesfaye',
          phone: '+251911223344',
          email: null,
          preferredContact: 'SMS',
          smsConsent: true,
        },
        preferredLanguage: 'en',
        history: [
          {
            id: '7',
            occurredAt: complaint.receivedAt,
            action: 'complaint.submitted',
            actor: { type: 'PUBLIC', id: null, name: null },
            before: null,
            after: {},
          },
        ],
      }),
    });
    renderRoute(`/app/complaints/${complaint.id}`);

    expect(
      await screen.findByRole('heading', { name: 'Fertiliser not delivered to our cooperative' }),
    ).toBeInTheDocument();
    expect(screen.getByRole('link', { name: '+251911223344' })).toHaveAttribute(
      'href',
      'tel:+251911223344',
    );
    expect(screen.getByText('Agreed to receive SMS messages')).toBeInTheDocument();
    expect(screen.getByText('Complaint submitted')).toBeInTheDocument();
    expect(screen.getByText(/Member of the public/)).toBeInTheDocument();
  });
});

describe('users and roles', () => {
  const users = [
    {
      id: 'u-admin',
      email: 'admin@moa.test',
      fullName: 'Dawit Alemu',
      role: 'ADMIN',
      isActive: true,
      mustChangePassword: false,
      lockedUntil: null,
      lastLoginAt: '2026-12-19T05:00:00.000Z',
      createdAt: '2026-12-01T05:00:00.000Z',
    },
  ];

  it('adds a user and shows the temporary password once', async () => {
    const fetchMock = mockApi({
      'GET /api/auth/me': ok(admin),
      'GET /api/staff/users': ok(users),
      'POST /api/staff/users': () => ({
        status: 201,
        body: {
          user: {
            ...users[0],
            id: 'u-new',
            email: 'sara@moa.test',
            fullName: 'Sara Haile',
            role: 'OFFICER',
            mustChangePassword: true,
          },
          temporaryPassword: 'kR7m-X4pQ-2sNa-Hb9c',
        },
      }),
    });
    const { user } = renderRoute('/app/settings/users');

    const table = await screen.findByRole('table');
    expect(within(table).getByText('(you)')).toBeInTheDocument();
    // Administrators cannot reset their own password here.
    expect(within(table).queryByRole('button', { name: /Reset password/ })).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Add user' }));
    const dialog = await screen.findByRole('dialog', { name: 'Add a user' });
    await user.click(within(dialog).getByRole('button', { name: 'Add user' }));
    expect(await within(dialog).findByRole('alert')).toHaveTextContent('Choose a role');

    await user.type(within(dialog).getByLabelText('Full name'), 'Sara Haile');
    await user.type(within(dialog).getByLabelText('Work email address'), 'sara@moa.test');
    await user.click(within(dialog).getByRole('radio', { name: /Complaints officer/ }));
    await user.click(within(dialog).getByRole('button', { name: 'Add user' }));

    const issued = await screen.findByRole('dialog', { name: 'Temporary password' });
    expect(within(issued).getByTestId('temporary-password')).toHaveTextContent(
      'kR7m-X4pQ-2sNa-Hb9c',
    );
    expect(sentBody(fetchMock, 2)).toEqual({
      email: 'sara@moa.test',
      fullName: 'Sara Haile',
      role: 'OFFICER',
    });

    // Escape does not close it: the password would be lost.
    await user.keyboard('{Escape}');
    expect(screen.getByRole('dialog', { name: 'Temporary password' })).toBeInTheDocument();
    await user.click(within(issued).getByRole('button', { name: 'I have given it to them' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('explains when the server refuses to remove the last administrator', async () => {
    const other = { ...users[0], id: 'u-other', email: 'other@moa.test', fullName: 'Other Admin' };
    mockApi({
      'GET /api/auth/me': ok(admin),
      'GET /api/staff/users': ok([users[0], other]),
      'PATCH /api/staff/users/u-other': () => ({
        status: 400,
        body: { code: 'LAST_ADMIN', message: 'x' },
      }),
    });
    const { user } = renderRoute('/app/settings/users');
    await user.click(await screen.findByRole('button', { name: 'Change Other Admin' }));
    const dialog = await screen.findByRole('dialog', { name: 'Change user' });
    await user.click(within(dialog).getByRole('radio', { name: /Complaints officer/ }));
    await user.click(within(dialog).getByRole('button', { name: 'Save changes' }));
    expect(await within(dialog).findByRole('alert')).toHaveTextContent(
      'This is the only active administrator',
    );
  });
});

describe('settings and categories', () => {
  it('lists what can be configured now and what is coming', async () => {
    mockApi({ 'GET /api/auth/me': ok(admin) });
    renderRoute('/app/settings');
    const main = await screen.findByRole('main');
    expect(await within(main).findByRole('link', { name: 'Users and roles' })).toHaveAttribute(
      'href',
      '/app/settings/users',
    );
    expect(within(main).getByText('Service levels and escalation')).toBeInTheDocument();
  });

  it('adds a subcategory under a category', async () => {
    const fetchMock = mockApi({
      'GET /api/auth/me': ok(admin),
      'GET /api/staff/categories': ok([
        {
          id: 'cat-service',
          code: 'SERVICE_DELIVERY',
          name: { en: 'Service delivery', am: null },
          isSensitive: false,
          isActive: true,
          sortOrder: 10,
          complaintCount: 3,
          children: [],
        },
      ]),
      'POST /api/staff/categories': () => ({ status: 201, body: { id: 'new', code: 'X' } }),
    });
    const { user } = renderRoute('/app/settings/categories');

    await user.click(
      await screen.findByRole('button', { name: 'Add subcategory Service delivery' }),
    );
    const dialog = await screen.findByRole('dialog', { name: 'Add a subcategory' });
    expect(within(dialog).getByText('Under: Service delivery')).toBeInTheDocument();
    await user.type(within(dialog).getByLabelText('Name in English'), 'Late payment');
    await user.click(within(dialog).getByRole('checkbox', { name: /Sensitive/ }));
    await user.click(within(dialog).getByRole('button', { name: 'Add' }));

    await vi.waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(sentBody(fetchMock, 2)).toEqual({
      parentId: 'cat-service',
      nameEn: 'Late payment',
      nameAm: null,
      isSensitive: true,
      sortOrder: 0,
    });
  });
});

describe('audit log', () => {
  it('names actions in plain words and shows the details on request', async () => {
    mockApi({
      'GET /api/auth/me': ok(admin),
      'GET /api/staff/audit': ok({
        items: [
          {
            id: '91',
            occurredAt: '2026-12-19T05:00:00.000Z',
            actorType: 'STAFF',
            actor: { id: 'u-admin', name: 'Dawit Alemu', email: 'admin@moa.test' },
            action: 'user.updated',
            entityType: 'staff_user',
            entityId: 'u-x',
            entityLabel: 'sara@moa.test',
            before: { role: 'OFFICER' },
            after: { role: 'ADMIN' },
            ipAddress: '10.0.0.5',
            userAgent: 'Edge',
            requestId: 'req-1',
          },
        ],
        nextCursor: null,
      }),
    });
    const { user } = renderRoute('/app/audit');

    const row = (await screen.findByText('User changed')).closest('tr');
    expect(row).not.toBeNull();
    expect(within(row!).getByText('Dawit Alemu')).toBeInTheDocument();
    expect(within(row!).getByText('sara@moa.test')).toBeInTheDocument();

    await user.click(within(row!).getByRole('button', { name: /Details/ }));
    expect(screen.getByText('10.0.0.5')).toBeInTheDocument();
    expect(screen.getByText(/"role": "ADMIN"/)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Show older entries' })).not.toBeInTheDocument();
  });
});
