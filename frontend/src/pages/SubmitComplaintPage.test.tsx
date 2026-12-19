import { screen, within } from '@testing-library/react';
import {
  categoriesFixture,
  mockApi,
  renderRoute,
  sentReport,
  workUnitsFixture,
} from '@/test/render';

const submitted = {
  referenceNumber: 'CMP-2026-00001256',
  trackingCode: 'K7MX-4P2R',
  submittedAt: '2026-12-18T09:30:00.000Z',
};

const DESCRIPTION = 'The store keeper asks farmers for money before releasing fertilizer.';

function api(submit: (body: unknown) => { status: number; body: unknown }) {
  return mockApi({
    'GET /api/public/categories': () => ({ status: 200, body: categoriesFixture }),
    'GET /api/public/work-units': () => ({ status: 200, body: workUnitsFixture }),
    'POST /api/public/complaints': submit,
  });
}

type User = ReturnType<typeof renderRoute>['user'];

/** Picks an answer inside one question: several questions offer "Yes" and "No". */
async function choose(user: User, question: string | RegExp, answer: string) {
  const group = screen.getByRole('radiogroup', { name: question });
  await user.click(within(group).getByRole('radio', { name: answer }));
}

async function fillValidAnonymousReport(user: User) {
  await user.click(
    await screen.findByRole('checkbox', { name: 'Asking for or accepting a bribe' }),
  );
  await user.click(screen.getByRole('button', { name: /Where did it happen\?/ }));
  await user.click(await screen.findByRole('option', { name: 'Finance and Procurement' }));
  await choose(user, 'Has it stopped, or is it still going on?', 'It is still going on');
  // Long answers are pasted: typing them key by key is slow in jsdom and tests nothing extra.
  await user.click(screen.getByRole('textbox', { name: 'Describe what happened' }));
  await user.paste(DESCRIPTION);
  await choose(user, 'Do you have evidence?', 'No');
  await choose(user, 'Are there people who know about this?', 'Yes');
  await choose(user, 'Have you reported this anywhere else?', 'No');
  await choose(user, 'Do you have a personal interest in this matter?', 'No');
  await choose(user, 'How do you want to report?', 'Anonymously');
  await user.click(screen.getByRole('checkbox', { name: /I confirm that the information/ }));
}

const submitButton = () => screen.getByRole('button', { name: 'Submit report' });

describe('Report corruption or maladministration', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('lists every problem at the top, focused, and links each one to its field', async () => {
    api(() => ({ status: 500, body: {} }));
    const { user } = renderRoute('/complaints/new');
    await screen.findByRole('checkbox', { name: 'Asking for or accepting a bribe' });
    expect(screen.getByText('You have 5,000 characters left')).toBeInTheDocument();

    await user.click(submitButton());

    const summary = screen.getByRole('alert');
    expect(summary).toHaveFocus();
    const links = within(summary)
      .getAllByRole('link')
      .map((l) => l.textContent);
    expect(links).toEqual([
      'Choose at least one kind of wrongdoing, or choose Other and describe it',
      'Choose where it happened',
      'Say whether it has stopped or is still going on',
      'Describe what happened',
      'Say whether you have evidence',
      'Say whether there are people who know about this',
      'Say whether you have reported this anywhere else',
      'Say whether you have a personal interest in this matter',
      'Choose how you want to report',
      'Confirm that the information you have given is true',
    ]);

    await user.click(within(summary).getByRole('link', { name: 'Describe what happened' }));
    expect(screen.getByRole('textbox', { name: 'Describe what happened' })).toHaveFocus();
  });

  it('submits an anonymous report as multipart and shows the reference number and tracking code', async () => {
    const fetchMock = api(() => ({ status: 201, body: submitted }));
    const { user, router } = renderRoute('/complaints/new');

    await fillValidAnonymousReport(user);
    await user.click(submitButton());

    expect(await screen.findByRole('heading', { name: 'Report submitted' })).toBeInTheDocument();
    expect(screen.getByTestId('reference-number')).toHaveTextContent('CMP-2026-00001256');
    expect(screen.getByTestId('tracking-code')).toHaveTextContent('K7MX-4P2R');
    // The code travels in memory only, never in the address bar.
    expect(router.state.location.pathname).toBe('/complaints/submitted');
    expect(router.state.location.search).toBe('');

    const submitCall = fetchMock.mock.calls.findIndex(([, init]) => init?.method === 'POST');
    expect(sentReport(fetchMock, submitCall)).toEqual({
      report: {
        tipTypeIds: ['tip-bribery'],
        workUnitId: 'wu-finance',
        incidentStatus: 'ONGOING',
        description: DESCRIPTION,
        harmToInstitution: false,
        harmToPeople: false,
        evidence: 'NO_EVIDENCE',
        hasWitnesses: true,
        reportedElsewhere: false,
        hasConflictOfInterest: false,
        isAnonymous: true,
        declaredTruthful: true,
        preferredLanguage: 'en',
      },
      files: [],
    });
  });

  it('asks for name and phone only for a report in confidence', async () => {
    api(() => ({ status: 201, body: submitted }));
    const { user } = renderRoute('/complaints/new');
    await screen.findByRole('checkbox', { name: 'Asking for or accepting a bribe' });

    expect(screen.queryByRole('textbox', { name: 'Full name' })).not.toBeInTheDocument();
    // Each way of reporting is explained, without the explanation becoming part of its name.
    expect(screen.getByRole('radio', { name: 'Anonymously' })).toHaveAccessibleDescription(
      /We will not know who you are/,
    );
    await choose(
      user,
      'How do you want to report?',
      'In confidence, with my name and phone number',
    );
    expect(screen.getByRole('textbox', { name: 'Full name' })).toBeInTheDocument();
    expect(screen.getByRole('textbox', { name: /Mobile phone number/ })).toBeInTheDocument();
    expect(screen.getByRole('textbox', { name: /Email address/ })).toBeInTheDocument();
  });

  it('attaches evidence files, lists them, and lets them be removed', async () => {
    const fetchMock = api(() => ({ status: 201, body: submitted }));
    const { user } = renderRoute('/complaints/new');
    await fillValidAnonymousReport(user);
    await choose(user, 'Do you have evidence?', 'Yes, I have evidence');

    const input = screen.getByLabelText('Attach your evidence');
    await user.upload(input, [
      new File(['%PDF-1.7'], 'receipt.pdf', { type: 'application/pdf' }),
      new File(['png'], 'photo.png', { type: 'image/png' }),
    ]);
    expect(screen.getByText('2 of 5 files chosen')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Remove photo.png' }));
    expect(screen.getByText('1 of 5 files chosen')).toBeInTheDocument();

    await user.click(submitButton());
    await screen.findByRole('heading', { name: 'Report submitted' });
    const submitCall = fetchMock.mock.calls.findIndex(([, init]) => init?.method === 'POST');
    expect(sentReport(fetchMock, submitCall)).toMatchObject({
      report: { evidence: 'HAS_EVIDENCE' },
      files: ['receipt.pdf'],
    });
  });

  it('shows errors from the API next to the right fields', async () => {
    api(() => ({
      status: 400,
      body: {
        code: 'VALIDATION_FAILED',
        message: 'Some answers need correcting.',
        errors: { workUnitId: ['Choose where it happened from the list'] },
      },
    }));
    const { user } = renderRoute('/complaints/new');
    await fillValidAnonymousReport(user);
    await user.click(submitButton());

    const summary = await screen.findByRole('alert');
    expect(within(summary).getByRole('link')).toHaveTextContent(
      'Choose where it happened from the list',
    );
  });

  it('explains a rate limit and keeps the answers', async () => {
    api(() => ({ status: 429, body: { message: 'ThrottlerException: Too Many Requests' } }));
    const { user } = renderRoute('/complaints/new');
    await fillValidAnonymousReport(user);
    await user.click(submitButton());

    expect(await screen.findByRole('alert')).toHaveTextContent(/Try again in 10 minutes/);
    expect(screen.getByRole('textbox', { name: 'Describe what happened' })).toHaveValue(
      DESCRIPTION,
    );
  });
});
