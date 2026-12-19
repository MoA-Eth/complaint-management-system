import { screen, within } from '@testing-library/react';
import { categoriesFixture, mockApi, renderRoute, sentBody } from '@/test/render';

const submitted = {
  referenceNumber: 'CMP-2026-00001256',
  trackingCode: 'K7MX-4P2R',
  submittedAt: '2026-12-18T09:30:00.000Z',
};

function api(submit: (body: unknown) => { status: number; body: unknown }) {
  return mockApi({
    'GET /api/public/categories': () => ({ status: 200, body: categoriesFixture }),
    'POST /api/public/complaints': submit,
  });
}

async function fillValidAnonymousComplaint(user: ReturnType<typeof renderRoute>['user']) {
  await user.click(await screen.findByRole('radio', { name: 'Service delivery' }));
  await user.click(screen.getByRole('radio', { name: 'Service was delayed' }));
  // Long answers are pasted: typing them key by key is slow in jsdom and tests nothing extra.
  await user.click(screen.getByRole('textbox', { name: 'Title' }));
  await user.paste('Seed delivery delayed');
  await user.click(screen.getByRole('textbox', { name: 'What happened?' }));
  await user.paste('The improved seed we paid for in March has still not been delivered.');
  await user.click(screen.getByRole('button', { name: /Region or city administration/ }));
  await user.click(await screen.findByRole('option', { name: 'Oromia' }));
  await user.click(screen.getByRole('radio', { name: 'No, stay anonymous' }));
}

describe('Make a complaint', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('lists every problem at the top, focused, and links each one to its field', async () => {
    api(() => ({ status: 500, body: {} }));
    const { user } = renderRoute('/complaints/new');
    await screen.findByRole('radio', { name: 'Service delivery' });
    expect(screen.getByText('You have 5,000 characters left')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Submit complaint' }));

    const summary = screen.getByRole('alert');
    expect(summary).toHaveFocus();
    const links = within(summary)
      .getAllByRole('link')
      .map((l) => l.textContent);
    expect(links).toEqual([
      'Choose what your complaint is about',
      'Enter a title for your complaint',
      'Describe what happened',
      'Choose the region where this happened',
      'Choose whether to give your name and contact details',
    ]);

    await user.click(
      within(summary).getByRole('link', { name: 'Enter a title for your complaint' }),
    );
    expect(screen.getByRole('textbox', { name: 'Title' })).toHaveFocus();
  });

  it('submits an anonymous complaint and shows the reference number and tracking code', async () => {
    const fetchMock = api(() => ({ status: 201, body: submitted }));
    const { user, router } = renderRoute('/complaints/new');

    await fillValidAnonymousComplaint(user);
    await user.click(screen.getByRole('button', { name: 'Submit complaint' }));

    expect(await screen.findByRole('heading', { name: 'Complaint submitted' })).toBeInTheDocument();
    expect(screen.getByTestId('reference-number')).toHaveTextContent('CMP-2026-00001256');
    expect(screen.getByTestId('tracking-code')).toHaveTextContent('K7MX-4P2R');
    // The code travels in memory only, never in the address bar.
    expect(router.state.location.pathname).toBe('/complaints/submitted');
    expect(router.state.location.search).toBe('');

    expect(sentBody(fetchMock, 1)).toEqual({
      categoryId: 'sub-delay',
      subject: 'Seed delivery delayed',
      description: 'The improved seed we paid for in March has still not been delivered.',
      region: 'OROMIA',
      isAnonymous: true,
      preferredLanguage: 'en',
    });
  });

  it('asks for SMS details only after choosing to give details and SMS', async () => {
    api(() => ({ status: 201, body: submitted }));
    const { user } = renderRoute('/complaints/new');
    await screen.findByRole('radio', { name: 'Service delivery' });

    expect(screen.queryByRole('textbox', { name: 'Full name' })).not.toBeInTheDocument();
    await user.click(screen.getByRole('radio', { name: 'Yes, give my details' }));
    expect(screen.getByRole('textbox', { name: 'Full name' })).toBeInTheDocument();
    expect(screen.queryByRole('textbox', { name: /Mobile phone number/ })).not.toBeInTheDocument();

    await user.click(screen.getByRole('radio', { name: 'By SMS' }));
    expect(screen.getByRole('textbox', { name: /Mobile phone number/ })).toBeInTheDocument();
    expect(screen.getByRole('checkbox', { name: /receive SMS messages/ })).toBeInTheDocument();
  });

  it('shows errors from the API next to the right fields', async () => {
    api(() => ({
      status: 400,
      body: {
        code: 'VALIDATION_FAILED',
        message: 'Some answers need correcting.',
        errors: { categoryId: ['Choose what your complaint is about from the list'] },
      },
    }));
    const { user } = renderRoute('/complaints/new');
    await fillValidAnonymousComplaint(user);
    await user.click(screen.getByRole('button', { name: 'Submit complaint' }));

    const summary = await screen.findByRole('alert');
    expect(within(summary).getByRole('link')).toHaveTextContent(
      'Choose what your complaint is about from the list',
    );
    expect(screen.getByRole('radiogroup', { name: 'Which of these is closest?' })).toHaveAttribute(
      'aria-invalid',
      'true',
    );
  });

  it('explains a rate limit and keeps the answers', async () => {
    api(() => ({ status: 429, body: { message: 'ThrottlerException: Too Many Requests' } }));
    const { user } = renderRoute('/complaints/new');
    await fillValidAnonymousComplaint(user);
    await user.click(screen.getByRole('button', { name: 'Submit complaint' }));

    expect(await screen.findByRole('alert')).toHaveTextContent(/Try again in 10 minutes/);
    expect(screen.getByRole('textbox', { name: 'Title' })).toHaveValue('Seed delivery delayed');
  });
});
