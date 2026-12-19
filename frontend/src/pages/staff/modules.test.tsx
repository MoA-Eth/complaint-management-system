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

/** Index of the first POST: other requests (menu badges, lists) come and go around it. */
const firstPost = (fetchMock: ReturnType<typeof mockApi>) =>
  fetchMock.mock.calls.findIndex(([, init]) => init?.method === 'POST');

/** A one-page list response, as the staff list endpoints return. */
const pageOf = <T,>(items: T[], pageSize = 25) => ({
  items,
  total: items.length,
  page: 1,
  pageSize,
});

const complaint = {
  responsibleUnit: null,
  assignee: null,
  id: '0193f0aa-0000-7000-8000-000000000001',
  referenceNumber: 'CMP-2026-00000042',
  summary: 'The store keeper asks farmers for money before releasing fertilizer.',
  status: 'SUBMITTED',
  channel: 'WEB',
  receivedAt: '2026-12-18T07:30:00.000Z',
  isAnonymous: false,
  tipTypes: [
    {
      id: 'tip-bribery',
      name: { en: 'Asking for or accepting a bribe', am: null },
      isSensitive: true,
    },
  ],
  otherTipType: null,
  workUnit: { id: 'wu-finance', name: { en: 'Finance and Procurement', am: null } },
};

const adminWorkUnits = [
  {
    id: 'wu-finance',
    code: 'FINANCE_PROCUREMENT',
    name: { en: 'Finance and Procurement', am: null },
    isActive: true,
    sortOrder: 30,
    reportCount: 12,
  },
  {
    id: 'wu-old',
    code: 'NOT_RECORDED',
    name: { en: 'Not recorded (older complaints)', am: null },
    isActive: false,
    sortOrder: 999,
    reportCount: 3,
  },
];

describe('dashboard', () => {
  it('leads with open complaints and offers the trend as a table', async () => {
    mockApi({
      'GET /api/auth/me': ok(officer),
      'GET /api/staff/dashboard': ok({
        totals: { all: 120, open: 87, receivedToday: 4, receivedLast7Days: 31, anonymous: 30 },
        byStatus: [{ status: 'SUBMITTED', count: 87 }],
        byChannel: [{ channel: 'WEB', count: 120 }],
        byTipType: [
          {
            categoryId: 'tip-bribery',
            name: { en: 'Asking for or accepting a bribe', am: null },
            count: 70,
          },
          { categoryId: null, name: null, count: 5 },
        ],
        byWorkUnit: [
          {
            workUnitId: 'wu-finance',
            name: { en: 'Finance and Procurement', am: null },
            count: 50,
          },
        ],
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
    expect(screen.getByRole('link', { name: 'Asking for or accepting a bribe' })).toHaveAttribute(
      'href',
      '/app/complaints?tipTypeId=tip-bribery',
    );
    expect(screen.getByRole('link', { name: 'Finance and Procurement' })).toHaveAttribute(
      'href',
      '/app/complaints?workUnitId=wu-finance',
    );
    expect(screen.getByText('Other (described by the reporter)')).toBeInTheDocument();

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
      'GET /api/staff/work-units': ok(adminWorkUnits),
      'GET /api/staff/complaints': ok({ items: [complaint], total: 1, page: 1, pageSize: 25 }),
    });
    const { user, router } = renderRoute('/app/complaints');

    const table = await screen.findByRole('table');
    const link = within(table).getByRole('link', { name: 'CMP-2026-00000042' });
    expect(link).toHaveAttribute('href', `/app/complaints/${complaint.id}`);
    expect(within(table).getByText('Asking for or accepting a bribe')).toBeInTheDocument();
    expect(within(table).getByText('Finance and Procurement')).toBeInTheDocument();
    expect(within(table).getByText('Sensitive')).toBeInTheDocument();
    expect(screen.getByText('Showing 1 to 1 of 1 complaint')).toBeInTheDocument();

    // The page's search sits in the top bar; Enter searches.
    await user.type(screen.getByRole('searchbox', { name: 'Search' }), 'fertiliser{Enter}');

    expect(router.state.location.search).toBe('?q=fertiliser');
    await vi.waitFor(() =>
      expect(requestedUrls(fetchMock)).toContain(
        '/api/staff/complaints?q=fertiliser&page=1&pageSize=25',
      ),
    );

    // The filters sit behind the filter button; the ones in use show as removable chips.
    await user.click(screen.getByRole('button', { name: 'Filters' }));
    const panel = await screen.findByRole('dialog', { name: 'Filters' });
    await user.click(within(panel).getByRole('button', { name: /Status/ }));
    await user.click(await screen.findByRole('option', { name: 'Received' }));
    expect(router.state.location.search).toBe('?q=fertiliser&status=SUBMITTED');
    await user.click(within(panel).getByRole('button', { name: 'Done' }));
    await vi.waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(screen.getByRole('button', { name: 'Filters, 1 in use' })).toBeInTheDocument();

    const inUse = screen.getByRole('list', { name: 'Search and filters in use' });
    expect(within(inUse).getByText('Search: “fertiliser”')).toBeInTheDocument();
    await user.click(within(inUse).getByRole('button', { name: 'Remove Status: Received' }));
    expect(router.state.location.search).toBe('?q=fertiliser');

    await user.click(screen.getByRole('button', { name: 'Clear search and filters' }));
    expect(router.state.location.search).toBe('');
    expect(screen.getByRole('searchbox', { name: 'Search' })).toHaveValue('');
  });

  it('shows a case with the complainant and its history', async () => {
    mockApi({
      'GET /api/auth/me': ok(officer),
      [`GET /api/staff/complaints/${complaint.id}`]: ok({
        ...complaint,
        description: 'The store keeper asks farmers for money before releasing fertilizer.',
        occurredOn: '2026-11-30',
        incidentStatus: 'ONGOING',
        suspectNames: 'Kebede Alemu, store keeper',
        suspectWorkUnit: null,
        estimatedLossBirr: '125000.00',
        harmToInstitution: false,
        harmToPeople: true,
        otherHarm: null,
        evidence: 'HAS_EVIDENCE',
        evidenceNote: 'Receipts',
        attachments: [
          {
            id: 'att-1',
            name: 'ደረሰኝ.pdf',
            mediaType: 'application/pdf',
            sizeBytes: 250_000,
            sha256: 'a'.repeat(64),
          },
        ],
        hasWitnesses: true,
        reportedElsewhere: true,
        reportedElsewhereTo: 'Federal Ethics and Anti-Corruption Commission',
        hasConflictOfInterest: false,
        statusChangedAt: complaint.receivedAt,
        complainant: {
          name: 'Almaz Tesfaye',
          phone: '+251911223344',
          email: null,
          preferredContact: 'NONE',
          smsConsent: false,
        },
        preferredLanguage: 'en',
        identityHidden: false,
        resolution: { summary: null, response: null, resolvedAt: null, closedAt: null },
        notes: [],
        allowedActions: ['register', 'reject', 'mark_duplicate'],
        canAddNote: true,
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
      await screen.findByRole('heading', { name: 'Asking for or accepting a bribe' }),
    ).toBeInTheDocument();
    expect(screen.getByText('30 November 2026')).toBeInTheDocument();
    expect(screen.getByText('125,000 birr')).toBeInTheDocument();
    expect(screen.getByText('Federal Ethics and Anti-Corruption Commission')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'ደረሰኝ.pdf' })).toHaveAttribute(
      'href',
      `/api/staff/complaints/${complaint.id}/attachments/att-1`,
    );
    expect(screen.getByRole('link', { name: '+251911223344' })).toHaveAttribute(
      'href',
      'tel:+251911223344',
    );
    expect(screen.getByText('Complaint submitted')).toBeInTheDocument();
    expect(screen.getByText(/Member of the public/)).toBeInTheDocument();

    // Where the case sits: back to the inbox, then this page.
    const crumbs = screen.getByRole('navigation', { name: 'Breadcrumb' });
    expect(within(crumbs).getByRole('link', { name: 'Complaints' })).toHaveAttribute(
      'href',
      '/app/complaints',
    );
    expect(within(crumbs).getByText('Details')).toHaveAttribute('aria-current', 'page');
    // The workspace theme is on <html>, so dialogs rendered outside the layout match it.
    expect(document.documentElement).toHaveAttribute('data-area', 'staff');
  });
});

describe('top bar', () => {
  it('searches complaints from any page and links to the public site', async () => {
    mockApi({
      'GET /api/auth/me': ok(admin),
      'GET /api/public/categories': ok(categoriesFixture),
      'GET /api/staff/work-units': ok(adminWorkUnits),
      'GET /api/staff/complaints': ok(pageOf([complaint])),
    });
    const { user, router } = renderRoute('/app/settings');

    // The public site link is in the account menu, and opens in a new tab.
    await user.click(await screen.findByRole('button', { name: 'Account: Dawit Alemu' }));
    const publicSite = await screen.findByRole('menuitem', { name: /Public site/ });
    expect(publicSite).toHaveAttribute('href', '/');
    expect(publicSite).toHaveAttribute('target', '_blank');
    expect(publicSite).toHaveAccessibleName('Public site (opens in a new tab)');
    await user.keyboard('{Escape}');
    await vi.waitFor(() => expect(screen.queryByRole('menu')).not.toBeInTheDocument());

    await user.type(
      screen.getByRole('searchbox', { name: 'Search complaints' }),
      'CMP-2026-00000042{Enter}',
    );
    expect(router.state.location.pathname).toBe('/app/complaints');
    expect(router.state.location.search).toBe('?q=CMP-2026-00000042');

    // On the inbox, the page's own search takes the top bar's place and shows what was searched.
    expect(await screen.findByText('Showing 1 to 1 of 1 complaint')).toBeInTheDocument();
    expect(screen.queryByRole('searchbox', { name: 'Search complaints' })).not.toBeInTheDocument();
    const topSearch = screen.getByRole('searchbox', { name: 'Search' });
    expect(topSearch).toHaveValue('CMP-2026-00000042');

    // A new search there keeps the filters and goes back to page 1.
    await router.navigate('/app/complaints?status=SUBMITTED&q=CMP-2026-00000042&page=2');
    await user.clear(topSearch);
    await user.type(topSearch, 'fertilizer{Enter}');
    expect(router.state.location.search).toBe('?status=SUBMITTED&q=fertilizer');

    // An empty search clears it, filters still kept.
    await user.clear(topSearch);
    await user.type(topSearch, '{Enter}');
    expect(router.state.location.search).toBe('?status=SUBMITTED');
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

  it('filters by role and status, and pages through the list', async () => {
    const fetchMock = mockApi({
      'GET /api/auth/me': ok(admin),
      'GET /api/staff/users': ok({ items: users, total: 60, page: 1, pageSize: 25 }),
    });
    const { user, router } = renderRoute('/app/settings/users?role=ADMIN&status=locked');

    expect(await screen.findByText('Showing 1 to 25 of 60 users')).toBeInTheDocument();
    await vi.waitFor(() =>
      expect(requestedUrls(fetchMock)).toContain(
        '/api/staff/users?role=ADMIN&status=locked&page=1&pageSize=25',
      ),
    );
    expect(screen.getByText('Page 1 of 3')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Next' }));
    expect(router.state.location.search).toBe('?role=ADMIN&status=locked&page=2');

    await user.type(screen.getByRole('searchbox', { name: 'Search' }), 'dawit{Enter}');
    // A new search starts again from the first page and keeps the filters.
    expect(router.state.location.search).toBe('?role=ADMIN&status=locked&q=dawit');

    await user.click(screen.getByRole('button', { name: 'Clear search and filters' }));
    expect(router.state.location.search).toBe('');
  });

  it('says so when no user matches', async () => {
    mockApi({
      'GET /api/auth/me': ok(admin),
      'GET /api/staff/users': ok(pageOf([])),
    });
    renderRoute('/app/settings/users?q=nobody');
    expect(await screen.findByText('No users match your search.')).toBeInTheDocument();
    expect(screen.queryByRole('table')).not.toBeInTheDocument();
  });

  it('adds a user and shows the temporary password once', async () => {
    const fetchMock = mockApi({
      'GET /api/auth/me': ok(admin),
      'GET /api/staff/users': ok(pageOf(users)),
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
    await user.click(within(dialog).getByRole('button', { name: /Role/ }));
    await user.click(await screen.findByRole('option', { name: 'Complaints officer' }));
    await user.click(within(dialog).getByRole('button', { name: 'Add user' }));

    const issued = await screen.findByRole('dialog', { name: 'Temporary password' });
    expect(within(issued).getByTestId('temporary-password')).toHaveTextContent(
      'kR7m-X4pQ-2sNa-Hb9c',
    );
    expect(sentBody(fetchMock, firstPost(fetchMock))).toEqual({
      email: 'sara@moa.test',
      fullName: 'Sara Haile',
      role: 'OFFICER',
      workUnitId: null,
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
      'GET /api/staff/users': ok(pageOf([users[0], other])),
      'PATCH /api/staff/users/u-other': () => ({
        status: 400,
        body: { code: 'LAST_ADMIN', message: 'x' },
      }),
    });
    const { user } = renderRoute('/app/settings/users');
    await user.click(await screen.findByRole('button', { name: 'Change Other Admin' }));
    const dialog = await screen.findByRole('dialog', { name: 'Change user' });
    await user.click(within(dialog).getByRole('button', { name: /Role/ }));
    await user.click(await screen.findByRole('option', { name: 'Complaints officer' }));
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

  it('searches categories and subcategories as you type', async () => {
    const base = { isSensitive: false, isActive: true, sortOrder: 0, complaintCount: 0 };
    mockApi({
      'GET /api/auth/me': ok(admin),
      'GET /api/staff/categories': ok([
        {
          ...base,
          id: 'cat-service',
          code: 'SERVICE_DELIVERY',
          name: { en: 'Service delivery', am: null },
          children: [
            {
              ...base,
              id: 'sub-late',
              code: 'SERVICE_DELIVERY.LATE',
              name: { en: 'Late payment', am: null },
              children: [],
            },
            {
              ...base,
              id: 'sub-rude',
              code: 'SERVICE_DELIVERY.RUDE',
              name: { en: 'Rude staff', am: null },
              children: [],
            },
          ],
        },
        {
          ...base,
          id: 'cat-land',
          code: 'LAND',
          name: { en: 'Land', am: null },
          isActive: false,
          children: [],
        },
      ]),
    });
    const { user } = renderRoute('/app/settings/categories');
    const table = await screen.findByRole('table');
    expect(within(table).getByText('Rude staff')).toBeInTheDocument();

    await user.type(screen.getByRole('searchbox', { name: 'Search' }), 'late');
    expect(screen.getByText('Showing 1 of 4 categories')).toBeInTheDocument();
    expect(within(table).getByText('Service delivery')).toBeInTheDocument();
    expect(within(table).getByText('Late payment')).toBeInTheDocument();
    expect(within(table).queryByText('Rude staff')).not.toBeInTheDocument();
    expect(within(table).queryByText('Land')).not.toBeInTheDocument();

    await user.type(screen.getByRole('searchbox', { name: 'Search' }), 'xyz');
    expect(screen.getByText('No categories match your search.')).toBeInTheDocument();
    expect(screen.queryByRole('table')).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Clear search and filters' }));
    expect(screen.getByRole('searchbox', { name: 'Search' })).toHaveValue('');
    expect(within(await screen.findByRole('table')).getByText('Land')).toBeInTheDocument();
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
    expect(sentBody(fetchMock, firstPost(fetchMock))).toEqual({
      parentId: 'cat-service',
      nameEn: 'Late payment',
      nameAm: null,
      isSensitive: true,
      sortOrder: 0,
    });
  });
});

describe('work unit settings', () => {
  it('lists work units with their report counts and adds one', async () => {
    const fetchMock = mockApi({
      'GET /api/auth/me': ok(admin),
      'GET /api/staff/work-units': ok(adminWorkUnits),
      'POST /api/staff/work-units': () => ({ status: 201, body: { id: 'new', code: 'SEED' } }),
    });
    const { user } = renderRoute('/app/settings/work-units');

    const table = await screen.findByRole('table');
    expect(within(table).getByText('Finance and Procurement')).toBeInTheDocument();
    expect(within(table).getByText('12')).toBeInTheDocument();

    await user.type(screen.getByRole('searchbox', { name: 'Search' }), 'finance');
    expect(screen.getByText('Showing 1 of 2 work units')).toBeInTheDocument();
    expect(within(table).queryByText('Not recorded (older complaints)')).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Add work unit' }));
    const dialog = await screen.findByRole('dialog', { name: 'Add a work unit' });
    await user.type(within(dialog).getByLabelText('Name in English'), 'Seed Quality Directorate');
    await user.click(within(dialog).getByRole('button', { name: 'Add' }));

    await vi.waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    const post = fetchMock.mock.calls.findIndex(([, init]) => init?.method === 'POST');
    expect(sentBody(fetchMock, post)).toEqual({
      nameEn: 'Seed Quality Directorate',
      nameAm: null,
      sortOrder: 100,
    });

    const crumbs = screen.getByRole('navigation', { name: 'Breadcrumb' });
    expect(within(crumbs).getByRole('link', { name: 'Settings' })).toBeInTheDocument();
    expect(within(crumbs).getByText('Work units')).toHaveAttribute('aria-current', 'page');

    // The close (✕) button leaves without saving.
    await user.click(screen.getByRole('button', { name: 'Add work unit' }));
    const again = await screen.findByRole('dialog', { name: 'Add a work unit' });
    await user.click(within(again).getByRole('button', { name: 'Close' }));
    await vi.waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(fetchMock.mock.calls.filter(([, init]) => init?.method === 'POST')).toHaveLength(1);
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
        total: 1,
        page: 1,
        pageSize: 50,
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
    expect(screen.queryByRole('navigation', { name: 'Pages' })).not.toBeInTheDocument();
  });

  it('searches by reference number and pages through older entries', async () => {
    const fetchMock = mockApi({
      'GET /api/auth/me': ok(admin),
      'GET /api/staff/audit': ok({ items: [], total: 0, page: 1, pageSize: 50 }),
      'GET /api/staff/audit?q=CMP-2026-00000042&page=1&pageSize=50': ok({
        items: [
          {
            id: '7',
            occurredAt: '2026-12-19T05:00:00.000Z',
            actorType: 'PUBLIC',
            actor: null,
            action: 'complaint.submitted',
            entityType: 'complaint',
            entityId: complaint.id,
            entityLabel: complaint.referenceNumber,
            before: null,
            after: null,
            ipAddress: null,
            userAgent: null,
            requestId: null,
          },
        ],
        total: 120,
        page: 1,
        pageSize: 50,
      }),
    });
    const { user, router } = renderRoute('/app/audit');
    expect(await screen.findByText('Nothing matches these filters.')).toBeInTheDocument();

    await user.type(screen.getByRole('searchbox', { name: 'Search' }), 'CMP-2026-00000042{Enter}');
    expect(await screen.findByText('Showing 1 to 50 of 120 entries')).toBeInTheDocument();
    expect(screen.getByText('Page 1 of 3')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Next' }));
    expect(router.state.location.search).toBe('?q=CMP-2026-00000042&page=2');
    await vi.waitFor(() =>
      expect(requestedUrls(fetchMock)).toContain(
        '/api/staff/audit?q=CMP-2026-00000042&page=2&pageSize=50',
      ),
    );
  });
});
