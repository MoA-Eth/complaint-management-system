import { fireEvent, screen, within } from '@testing-library/react';
import {
  DEFAULT_PERMISSIONS,
  mockApi,
  teamLead,
  ok,
  renderRoute,
  requestedUrls,
} from '@/test/render';

const as = (role: string, workUnitId: string | null = null) => ({
  ...teamLead,
  user: {
    ...teamLead.user,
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
  decisionResponses: [],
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
  it('sends case officers straight to their own cases, with no dashboard', async () => {
    const fetchMock = mockApi({
      'GET /api/auth/me': ok(as('CASE_OFFICER', 'wu-finance')),
      'GET /api/staff/complaints': ok({ items: [], total: 0, page: 1, pageSize: 25 }),
      'GET /api/public/categories': ok([]),
      'GET /api/staff/work-units': ok(units),
    });
    const { router } = renderRoute('/dashboard');

    expect(await screen.findByRole('heading', { name: 'My cases', level: 1 })).toBeVisible();
    expect(router.state.location.pathname).toBe('/complaints');
    const menu = screen.getAllByRole('navigation', { name: 'Staff menu' })[0];
    expect(within(menu).getByRole('link', { name: 'EthicsPoint management' })).toBeVisible();
    expect(within(menu).getByRole('link', { name: 'Decision response' })).toBeVisible();
    expect(within(menu).queryByRole('link', { name: 'Dashboard' })).not.toBeInTheDocument();
    expect(within(menu).queryByRole('link', { name: 'Reports' })).not.toBeInTheDocument();
    expect(requestedUrls(fetchMock).some((url) => url.includes('/dashboard'))).toBe(false);
    // No "assigned to" choice: everything they see is theirs.
    await screen.findByRole('button', { name: 'More filters' });
  });

  it('gives senior managers the figures and the cases awaiting their decision', async () => {
    mockApi({ 'GET /api/auth/me': ok(as('SENIOR_MANAGER')) });
    renderRoute('/settings');

    expect(
      await screen.findByRole('heading', { name: 'You do not have access to this page' }),
    ).toBeVisible();
    const menu = screen.getAllByRole('navigation', { name: 'Staff menu' })[0];
    expect(within(menu).getByRole('link', { name: 'Dashboard' })).toBeVisible();
    expect(within(menu).getByRole('link', { name: 'Reports' })).toBeVisible();
    expect(within(menu).getByRole('link', { name: /Awaiting decision/ })).toBeVisible();
    expect(within(menu).getByRole('link', { name: 'EthicsPoint management' })).toBeVisible();
    expect(within(menu).queryByRole('link', { name: 'Settings' })).not.toBeInTheDocument();
  });

  it('lets auditors open the audit log but not settings', async () => {
    mockApi({ 'GET /api/auth/me': ok(as('AUDITOR')) });
    renderRoute('/settings');
    expect(
      await screen.findByRole('heading', { name: 'You do not have access to this page' }),
    ).toBeVisible();
    const menu = screen.getAllByRole('navigation', { name: 'Staff menu' })[0];
    expect(within(menu).getByRole('link', { name: 'Audit log' })).toBeVisible();
    expect(within(menu).getByRole('link', { name: 'Decision response' })).toBeVisible();
    expect(within(menu).queryByRole('link', { name: 'Settings' })).not.toBeInTheDocument();
  });
});

describe('handling a case', () => {
  it('records a paper decision and closes an assigned case', async () => {
    let submitted: unknown;
    const caseOfficer = as('CASE_OFFICER', 'wu-finance');
    mockApi({
      'GET /api/auth/me': ok(caseOfficer),
      'GET /api/staff/complaints': ok({
        items: [
          {
            ...base,
            status: 'AWAITING_DECISION',
            assignee: { id: caseOfficer.user.id, name: caseOfficer.user.fullName },
          },
        ],
        total: 1,
        page: 1,
        pageSize: 25,
      }),
      [CASE]: ok({
        ...base,
        status: 'AWAITING_DECISION',
        assignee: { id: caseOfficer.user.id, name: caseOfficer.user.fullName },
      }),
      'POST /api/staff/complaints/decision-responses': (body) => {
        submitted = body;
        return { status: 200, body: { status: 'CLOSED' } };
      },
    });
    const { user } = renderRoute('/decision-response');

    await user.click(await screen.findByRole('button', { name: /Select an EthicsPoint report/ }));
    await user.click(await screen.findByRole('option', { name: /CMP-2026-00000099/ }));
    const preview = screen.getByRole('region', { name: 'Selected EthicsPoint report' });
    expect(within(preview).getByText(base.description)).toBeVisible();
    await user.type(screen.getByLabelText('Decision taken'), 'Release the withheld payment.');
    fireEvent.change(screen.getByLabelText('Date of the decision'), {
      target: { value: '2026-12-23' },
    });
    await user.type(screen.getByLabelText(/Remark/), 'Signed paper copy received.');
    await user.click(screen.getByRole('button', { name: 'Submit decision' }));

    expect(
      await screen.findByText(
        'The decision has been recorded successfully and the tip is now closed.',
      ),
    ).toBeVisible();
    expect(submitted).toEqual({
      complaintId: base.id,
      decisionTaken: 'Release the withheld payment.',
      decisionDate: '2026-12-23',
      remark: 'Signed paper copy received.',
    });
  });

  it('clears a prior submit error when the selected complaint changes', async () => {
    const caseOfficer = as('CASE_OFFICER', 'wu-finance');
    const secondId = '0193f0aa-0000-7000-8000-000000000008';
    mockApi({
      'GET /api/auth/me': ok(caseOfficer),
      'GET /api/staff/complaints': ok({
        items: [
          {
            ...base,
            status: 'AWAITING_DECISION',
            assignee: { id: caseOfficer.user.id, name: caseOfficer.user.fullName },
          },
          {
            ...base,
            id: secondId,
            referenceNumber: 'CMP-2026-00000098',
            status: 'AWAITING_DECISION',
            assignee: { id: caseOfficer.user.id, name: caseOfficer.user.fullName },
          },
        ],
        total: 2,
        page: 1,
        pageSize: 25,
      }),
      [CASE]: ok({ ...base, status: 'AWAITING_DECISION' }),
      [`GET /api/staff/complaints/${secondId}`]: ok({
        ...base,
        id: secondId,
        referenceNumber: 'CMP-2026-00000098',
        status: 'AWAITING_DECISION',
      }),
      'POST /api/staff/complaints/decision-responses': () => ({
        status: 500,
        body: { message: 'Temporary failure' },
      }),
    });
    const { user } = renderRoute('/decision-response');

    await user.click(await screen.findByRole('button', { name: /Select an EthicsPoint report/ }));
    await user.click(await screen.findByRole('option', { name: /CMP-2026-00000099/ }));
    await user.type(screen.getByLabelText('Decision taken'), 'Decision text');
    fireEvent.change(screen.getByLabelText('Date of the decision'), {
      target: { value: '2026-12-23' },
    });
    await user.click(screen.getByRole('button', { name: 'Submit decision' }));
    expect(
      await screen.findByText(
        'Sorry, something went wrong on our side. Try again in a few minutes.',
      ),
    ).toBeVisible();

    await user.click(screen.getByRole('button', { name: /CMP-2026-00000099/ }));
    await user.click(await screen.findByRole('option', { name: /CMP-2026-00000098/ }));
    expect(
      screen.queryByText('Sorry, something went wrong on our side. Try again in a few minutes.'),
    ).not.toBeInTheDocument();
  });

  it('lets a team lead assign a registered case to a case officer', async () => {
    let body: unknown;
    mockApi({
      'GET /api/auth/me': ok(as('TEAM_LEAD')),
      [CASE]: ok({ ...base, allowedActions: ['assign', 'reject', 'mark_duplicate'] }),
      'GET /api/staff/work-units': ok(units),
      'GET /api/staff/complaints/assignees': ok([{ id: 'u-inv', name: 'Meron Alemu' }]),
      [ACT]: (sent) => {
        body = sent;
        return { status: 200, body: { status: 'ASSIGNED' } };
      },
    });
    const { user } = renderRoute(`/complaints/${base.id}`);

    await user.click(await screen.findByRole('button', { name: 'Assign' }));
    const dialog = await screen.findByRole('dialog', { name: 'Assign the investigation' });
    await user.click(within(dialog).getByRole('button', { name: /^Assign$/ }));
    expect(within(dialog).getAllByText('Choose who will investigate')[0]).toBeVisible();

    await user.click(within(dialog).getByRole('button', { name: /Officer/ }));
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

  it('asks a case officer for findings and a response before proposing a resolution', async () => {
    let body: unknown;
    mockApi({
      'GET /api/auth/me': ok(as('CASE_OFFICER', 'wu-finance')),
      [CASE]: ok({
        ...base,
        status: 'UNDER_INVESTIGATION',
        assignee: { id: 'u-caseOfficer', name: 'CASE_OFFICER User' },
        allowedActions: ['await_info', 'propose'],
      }),
      'GET /api/staff/work-units': ok(units),
      [ACT]: (sent) => {
        body = sent;
        return { status: 200, body: { status: 'RESOLUTION_PROPOSED' } };
      },
    });
    const { user } = renderRoute(`/complaints/${base.id}`);

    await user.click(await screen.findByRole('button', { name: 'Propose resolution' }));
    const dialog = await screen.findByRole('dialog', { name: 'Propose a resolution' });
    await user.click(within(dialog).getByRole('button', { name: 'Send for review' }));
    expect(within(dialog).getAllByText('Write what was found and what was done')[0]).toBeVisible();

    await user.type(within(dialog).getByLabelText('Findings and action taken'), 'Confirmed.');
    await user.type(within(dialog).getByLabelText('Response to the reporter'), 'Action taken.');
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
    renderRoute(`/complaints/${base.id}`);

    expect(await screen.findByText('Waiting for a team lead to assign it.')).toBeVisible();
    expect(screen.queryByLabelText('Add a note')).not.toBeInTheDocument();
    expect(screen.queryByText('Almaz Tesfaye')).not.toBeInTheDocument();
  });
});
