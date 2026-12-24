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
  trackingCode: 'ABCD-K7MX-4P2R',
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

/** Long answers are pasted: typing them key by key is slow in jsdom and tests nothing extra. */
async function fillDescription(user: User, label: string | RegExp) {
  await user.click(await screen.findByRole('textbox', { name: label }));
  await user.paste(DESCRIPTION);
}

const next = (user: User) => user.click(screen.getByRole('button', { name: 'Continue' }));
const page = (name: string) => screen.findByRole('heading', { level: 2, name });

/** A tip with only its description, up to the last page. */
async function tipToReview(user: User) {
  await fillDescription(user, 'Describe the incident');
  await choose(user, 'Would you like to provide additional details?', 'No, continue');
  await next(user);
  await page('Check and send');
}

async function send(user: User) {
  await user.click(screen.getByRole('checkbox', { name: /I confirm that the information/ }));
  await user.click(screen.getByRole('button', { name: 'Send' }));
}

const postedReport = (fetchMock: ReturnType<typeof api>) =>
  sentReport(
    fetchMock,
    fetchMock.mock.calls.findIndex(([, init]) => init?.method === 'POST'),
  );

describe('Give a tip', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('needs only the description, and sends it anonymously', async () => {
    const fetchMock = api(() => ({ status: 201, body: submitted }));
    const { user, router } = renderRoute('/complaints/new/tip');
    expect(await screen.findByText('Step 1 of 2')).toBeInTheDocument();
    // The description has no length limit, so no counter is shown.
    expect(screen.queryByText(/characters left/)).not.toBeInTheDocument();

    // Nothing typed: the one required question is named at the top, focused, linked to the field.
    await next(user);
    const summary = screen.getByRole('alert');
    expect(summary).toHaveFocus();
    await user.click(within(summary).getByRole('link', { name: 'Describe what happened' }));
    expect(screen.getByRole('textbox', { name: 'Describe the incident' })).toHaveFocus();

    await tipToReview(user);
    expect(screen.getByText('Step 2 of 2')).toBeInTheDocument();
    expect(screen.getByText(DESCRIPTION)).toBeInTheDocument();
    await send(user);

    expect(await screen.findByRole('heading', { name: 'Report submitted' })).toBeInTheDocument();
    expect(screen.getByTestId('tracking-code')).toHaveTextContent('ABCD-K7MX-4P2R');
    // The code travels in memory only, never in the address bar.
    expect(router.state.location.pathname).toBe('/complaints/submitted');
    expect(router.state.location.search).toBe('');
    expect(postedReport(fetchMock)).toEqual({
      report: {
        kind: 'TIP',
        description: DESCRIPTION,
        isAnonymous: true,
        declaredTruthful: true,
        preferredLanguage: 'en',
      },
      files: [],
    });
  });

  it('adds the optional pages when the reporter wants to give more details', async () => {
    const fetchMock = api(() => ({ status: 201, body: submitted }));
    const { user } = renderRoute('/complaints/new/tip');
    await fillDescription(user, 'Describe the incident');
    await choose(user, 'Would you like to provide additional details?', 'Yes, add more details');
    expect(screen.getByText('Step 1 of 5')).toBeInTheDocument();
    await next(user);

    await page('About what happened');
    await user.click(screen.getByRole('checkbox', { name: 'Asking for or accepting a bribe' }));
    await next(user);

    await page('Evidence and witnesses');
    await choose(user, /Do you have evidence\?/, 'Yes, I have evidence');
    await user.upload(screen.getByLabelText('Attach your evidence'), [
      new File(['%PDF-1.7'], 'receipt.pdf', { type: 'application/pdf' }),
      new File(['png'], 'photo.png', { type: 'image/png' }),
    ]);
    expect(screen.getByText('2 of 5 files chosen')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Remove photo.png' }));
    expect(screen.getByText('1 of 5 files chosen')).toBeInTheDocument();
    await next(user);

    await page('About you');
    // Each way of reporting is explained, without the explanation becoming part of its name.
    expect(screen.getByRole('radio', { name: 'Anonymously' })).toHaveAccessibleDescription(
      /We will not know who you are/,
    );
    await choose(
      user,
      'How do you want to report?',
      'In confidence, with my name and phone number',
    );
    await user.type(screen.getByRole('textbox', { name: 'Full name' }), 'Abebe Kebede');
    await user.type(screen.getByRole('textbox', { name: /Mobile phone number/ }), '0911234567');
    await next(user);

    await page('Check and send');
    await send(user);
    await screen.findByRole('heading', { name: 'Report submitted' });
    expect(postedReport(fetchMock)).toMatchObject({
      report: {
        kind: 'TIP',
        tipTypeIds: ['tip-bribery'],
        evidence: 'HAS_EVIDENCE',
        isAnonymous: false,
        complainantName: 'Abebe Kebede',
        complainantPhone: '0911234567',
      },
      files: ['receipt.pdf'],
    });
  });

  it('explains a rate limit and keeps the answers', async () => {
    api(() => ({ status: 429, body: { message: 'ThrottlerException: Too Many Requests' } }));
    const { user } = renderRoute('/complaints/new/tip');
    await tipToReview(user);
    await send(user);

    expect(await screen.findByRole('alert')).toHaveTextContent(/Try again in 10 minutes/);
    expect(screen.getByText(DESCRIPTION)).toBeInTheDocument();
  });
});

describe('Make a complaint', () => {
  afterEach(() => vi.unstubAllGlobals());

  async function fillComplaint(user: User) {
    await user.click(
      await screen.findByRole('checkbox', { name: 'Asking for or accepting a bribe' }),
    );
    await user.click(screen.getByRole('button', { name: /Which department or office/ }));
    await user.click(await screen.findByRole('option', { name: 'Finance and Procurement' }));
    await fillDescription(user, 'Describe your EthicsPoint report');
    await next(user);
    await page('How we can reach you');
  }

  it('needs the type, department, description, name and phone', async () => {
    const fetchMock = api(() => ({ status: 201, body: submitted }));
    const { user } = renderRoute('/complaints/new/complaint');
    await screen.findByRole('checkbox', { name: 'Asking for or accepting a bribe' });

    await next(user);
    const links = within(screen.getByRole('alert'))
      .getAllByRole('link')
      .map((l) => l.textContent);
    expect(links).toEqual([
      'Choose what your EthicsPoint report is about, or choose Other and describe it',
      'Choose which department or office your EthicsPoint report is about',
      'Describe what happened',
    ]);

    await fillComplaint(user);
    await next(user);
    expect(
      within(screen.getByRole('alert'))
        .getAllByRole('link')
        .map((l) => l.textContent),
    ).toEqual(['Enter your full name', expect.stringMatching(/Enter an Ethiopian mobile number/)]);
    await user.type(screen.getByRole('textbox', { name: 'Full name' }), 'Abebe Kebede');
    await user.type(screen.getByRole('textbox', { name: /Mobile phone number/ }), '0911234567');
    await next(user);

    await page('Check and send');
    await send(user);
    await screen.findByRole('heading', { name: 'Report submitted' });
    expect(postedReport(fetchMock)).toEqual({
      report: {
        kind: 'COMPLAINT',
        tipTypeIds: ['tip-bribery'],
        workUnitId: 'wu-finance',
        description: DESCRIPTION,
        complainantName: 'Abebe Kebede',
        complainantPhone: '0911234567',
        declaredTruthful: true,
        preferredLanguage: 'en',
      },
      files: [],
    });
  });

  it('takes the complainant back to the page with an error from the API', async () => {
    api(() => ({
      status: 400,
      body: {
        code: 'VALIDATION_FAILED',
        message: 'Some answers need correcting.',
        errors: { workUnitId: ['Choose where it happened from the list'] },
      },
    }));
    const { user } = renderRoute('/complaints/new/complaint');
    await fillComplaint(user);
    await user.type(screen.getByRole('textbox', { name: 'Full name' }), 'Abebe Kebede');
    await user.type(screen.getByRole('textbox', { name: /Mobile phone number/ }), '0911234567');
    await next(user);
    await page('Check and send');
    await send(user);

    expect(await page('Your EthicsPoint report')).toBeInTheDocument();
    expect(within(screen.getByRole('alert')).getByRole('link')).toHaveTextContent(
      'Choose where it happened from the list',
    );
  });
});
