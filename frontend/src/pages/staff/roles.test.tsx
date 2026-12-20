import { screen, within } from '@testing-library/react';
import {
  DEFAULT_PERMISSIONS,
  mockApi,
  officer,
  ok,
  renderRoute,
  requestedUrls,
} from '@/test/render';

const as = (role: string, workUnitId: string | null = null) => ({
  ...officer,
  user: {
    ...officer.user,
    id: `u-${role.toLowerCase()}`,
    fullName: `${role} User`,
    role,
    permissions: DEFAULT_PERMISSIONS[role],
    workUnitId,
  },
});

const units = [
  {
    id: 'wu-finance',
    code: 'FINANCE_PROCUREMENT',
    name: { en: 'Finance and Procurement', am: null },
    isActive: true,
    sortOrder: 30,
    reportCount: 1,
  },
];

const base = {
  id: '0193f0aa-0000-7000-8000-000000000009',
  referenceNumber: 'CMP-2026-00000099',
  summary: 'Money asked for fertilizer.',
  status: 'REGISTERED',
  channel: 'WEB',
  receivedAt: '2026-12-18T07:30:00.000Z',
  isAnonymous: false,
  tipTypes: [
    {
      id: 'tip-bribery',
      name: { en: 'Asking for or accepting a bribe', am: null },
      isSensitive: true,
      committeeByDefault: false,
    },
  ],
  otherTipType: null,
  committeeSize: 0,
  isCommitteeMember: false,
  workUnit: { id: 'wu-finance', name: { en: 'Finance and Procurement', am: null } },
  responsibleUnit: null,
  assignee: null,
  description: 'The store keeper asks farmers for money.',
  occurredOn: null,
  incidentStatus: 'ONGOING',
  suspectNames: null,
  suspectWorkUnit: null,
  estimatedLossBirr: null,
  harmToInstitution: false,
  harmToPeople: false,
  otherHarm: null,
  evidence: 'NO_EVIDENCE',
  evidenceNote: null,
  attachments: [],
  hasWitnesses: false,
  reportedElsewhere: false,
  reportedElsewhereTo: null,
  hasConflictOfInterest: false,
  statusChangedAt: '2026-12-18T07:30:00.000Z',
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
  decision: null,
  notes: [],
  allowedActions: [] as string[],
  canAddNote: true,
  canAddFiles: false,
  committee: [],
  canGiveOpinion: false,
  infoRequest: null,
  replies: [],
  feedback: [],
  history: [],
};
const CASE = `GET /api/staff/complaints/${base.id}`;
const ACT = `POST /api/staff/complaints/${base.id}/actions`;

describe('menus and landing page per role', () => {
  it('sends investigators straight to their own cases, with no dashboard', async () => {
    const fetchMock = mockApi({
      'GET /api/auth/me': ok(as('INVESTIGATOR', 'wu-finance')),
      'GET /api/staff/complaints': ok({ items: [], total: 0, page: 1, pageSize: 25 }),
      'GET /api/public/categories': ok([]),
      'GET /api/staff/work-units': ok(units),
    });
    const { router } = renderRoute('/app');

    expect(await screen.findByRole('heading', { name: 'My cases', level: 1 })).toBeVisible();
    expect(router.state.location.pathname).toBe('/app/complaints');
    const menu = screen.getAllByRole('navigation', { name: 'Staff menu' })[0];
    expect(within(menu).getByRole('link', { name: 'My cases' })).toBeVisible();
    expect(within(menu).queryByRole('link', { name: 'Dashboard' })).not.toBeInTheDocument();
    expect(within(menu).queryByRole('link', { name: 'Reports' })).not.toBeInTheDocument();
    expect(requestedUrls(fetchMock).some((url) => url.includes('/dashboard'))).toBe(false);
    // No "assigned to" choice: everything they see is theirs.
    await screen.findByRole('button', { name: 'Filters' });
  });

  it('gives executives the figures and the cases awaiting their decision', async () => {
    mockApi({ 'GET /api/auth/me': ok(as('VIEWER')) });
    renderRoute('/app/settings');

    expect(
      await screen.findByRole('heading', { name: 'You do not have access to this page' }),
    ).toBeVisible();
    const menu = screen.getAllByRole('navigation', { name: 'Staff menu' })[0];
    expect(within(menu).getByRole('link', { name: 'Dashboard' })).toBeVisible();
    expect(within(menu).getByRole('link', { name: 'Reports' })).toBeVisible();
    expect(within(menu).getByRole('link', { name: /Awaiting decision/ })).toBeVisible();
    expect(within(menu).getByRole('link', { name: 'Complaints' })).toBeVisible();
    expect(within(menu).queryByRole('link', { name: 'Settings' })).not.toBeInTheDocument();
  });

  it('lets auditors open the audit log but not settings', async () => {
    mockApi({ 'GET /api/auth/me': ok(as('AUDITOR')) });
    renderRoute('/app/settings');
    expect(
      await screen.findByRole('heading', { name: 'You do not have access to this page' }),
    ).toBeVisible();
    const menu = screen.getAllByRole('navigation', { name: 'Staff menu' })[0];
    expect(within(menu).getByRole('link', { name: 'Audit log' })).toBeVisible();
    expect(within(menu).queryByRole('link', { name: 'Settings' })).not.toBeInTheDocument();
  });
});

describe('handling a case', () => {
  it('lets an officer assign a registered case to an investigator', async () => {
    let body: unknown;
    mockApi({
      'GET /api/auth/me': ok(as('OFFICER')),
      [CASE]: ok({ ...base, allowedActions: ['assign', 'reject', 'mark_duplicate'] }),
      'GET /api/staff/work-units': ok(units),
      'GET /api/staff/complaints/assignees': ok([{ id: 'u-inv', name: 'Meron Alemu' }]),
      [ACT]: (sent) => {
        body = sent;
        return { status: 200, body: { status: 'ASSIGNED' } };
      },
    });
    const { user } = renderRoute(`/app/complaints/${base.id}`);

    await user.click(await screen.findByRole('button', { name: 'Assign' }));
    const dialog = await screen.findByRole('dialog', { name: 'Assign the investigation' });
    await user.click(within(dialog).getByRole('button', { name: /^Assign$/ }));
    expect(within(dialog).getAllByText('Choose who will investigate')[0]).toBeVisible();

    await user.click(within(dialog).getByRole('button', { name: /Investigator/ }));
    await user.click(await screen.findByRole('option', { name: 'Meron Alemu' }));
    await user.type(within(dialog).getByLabelText(/^Note/), 'Start this week.');
    await user.click(within(dialog).getByRole('button', { name: /^Assign$/ }));

    await vi.waitFor(() => expect(body).toBeDefined());
    expect(body).toEqual({
      action: 'assign',
      assigneeId: 'u-inv',
      memberIds: [],
      note: 'Start this week.',
    });
  });

  it('asks an investigator for findings and a response before proposing a resolution', async () => {
    let body: unknown;
    mockApi({
      'GET /api/auth/me': ok(as('INVESTIGATOR', 'wu-finance')),
      [CASE]: ok({
        ...base,
        status: 'UNDER_INVESTIGATION',
        assignee: { id: 'u-investigator', name: 'INVESTIGATOR User' },
        allowedActions: ['await_info', 'propose'],
      }),
      'GET /api/staff/work-units': ok(units),
      [ACT]: (sent) => {
        body = sent;
        return { status: 200, body: { status: 'RESOLUTION_PROPOSED' } };
      },
    });
    const { user } = renderRoute(`/app/complaints/${base.id}`);

    await user.click(await screen.findByRole('button', { name: 'Propose resolution' }));
    const dialog = await screen.findByRole('dialog', { name: 'Propose a resolution' });
    await user.click(within(dialog).getByRole('button', { name: 'Send for review' }));
    expect(within(dialog).getAllByText('Write what was found and what was done')[0]).toBeVisible();

    await user.type(within(dialog).getByLabelText('Findings and action taken'), 'Confirmed.');
    await user.type(within(dialog).getByLabelText('Response to the complainant'), 'Action taken.');
    await user.click(within(dialog).getByRole('button', { name: 'Send for review' }));
    await vi.waitFor(() =>
      expect(body).toEqual({ action: 'propose', summary: 'Confirmed.', response: 'Action taken.' }),
    );
  });

  it('shows auditors the case but not the reporter, with nothing to do', async () => {
    mockApi({
      'GET /api/auth/me': ok(as('AUDITOR')),
      [CASE]: ok({ ...base, complainant: null, identityHidden: true, canAddNote: false }),
    });
    renderRoute(`/app/complaints/${base.id}`);

    expect(
      await screen.findByText('Your role does not show who reported this complaint.'),
    ).toBeVisible();
    expect(screen.getByText('There is nothing for you to do on this case now.')).toBeVisible();
    expect(screen.queryByLabelText('Add a note')).not.toBeInTheDocument();
    expect(screen.queryByText('Almaz Tesfaye')).not.toBeInTheDocument();
  });
});
