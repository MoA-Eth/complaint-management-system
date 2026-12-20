import { screen } from '@testing-library/react';
import { mockApi, renderRoute, sentBody } from '@/test/render';

const status = {
  referenceNumber: 'CMP-2026-00001256',
  status: 'SUBMITTED',
  submittedAt: '2026-12-18T09:30:00.000Z',
  lastUpdatedAt: '2026-12-18T09:30:00.000Z',
  tipTypes: [{ en: 'Asking for or accepting a bribe', am: null }],
  otherTipType: 'Selling donated seed',
  workUnit: { en: 'Finance and Procurement', am: null },
  expectedResolutionAt: null,
  response: null,
  infoRequest: null,
  canGiveFeedback: false,
  feedback: null,
};

async function lookUp(
  user: ReturnType<typeof renderRoute>['user'],
  reference: string,
  code: string,
) {
  await user.type(await screen.findByRole('textbox', { name: /Reference number/ }), reference);
  await user.type(screen.getByRole('textbox', { name: /Tracking code/ }), code);
  await user.click(screen.getByRole('button', { name: 'Check status' }));
}

describe('Check the status of a report', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('shows the status and details in Addis Ababa time', async () => {
    const fetchMock = mockApi({
      'POST /api/public/complaints/track': () => ({ status: 200, body: status }),
    });
    const { user } = renderRoute('/complaints/track');
    await lookUp(user, 'CMP-2026-00001256', 'k7mx-4p2r');

    expect(
      await screen.findByRole('heading', { name: 'Report CMP-2026-00001256' }),
    ).toBeInTheDocument();
    expect(screen.getByText('Received')).toBeInTheDocument();
    expect(
      screen.getByText('Asking for or accepting a bribe, Selling donated seed'),
    ).toBeInTheDocument();
    expect(screen.getByText('Finance and Procurement')).toBeInTheDocument();
    expect(screen.getAllByText('18 December 2026 at 12:30')).toHaveLength(2);
    expect(screen.getByText('No response yet')).toBeInTheDocument();
    expect(sentBody(fetchMock)).toEqual({
      referenceNumber: 'CMP-2026-00001256',
      trackingCode: 'k7mx-4p2r',
    });
  });

  it('checks the format before sending anything', async () => {
    const fetchMock = mockApi({});
    const { user } = renderRoute('/complaints/track');
    await lookUp(user, '1256', 'abc');

    expect(screen.getByRole('alert')).toHaveTextContent(/reference number exactly as given/);
    expect(screen.getByRole('alert')).toHaveTextContent(/8-character tracking code/);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('explains when no complaint matches', async () => {
    mockApi({
      'POST /api/public/complaints/track': () => ({
        status: 404,
        body: { code: 'COMPLAINT_NOT_FOUND', message: 'not found' },
      }),
    });
    const { user } = renderRoute('/complaints/track');
    await lookUp(user, 'CMP-2026-00001256', 'AAAA-AAAA');
    expect(await screen.findByRole('alert')).toHaveTextContent(/could not find a report/);
  });

  it('says when tracking is paused after too many wrong codes', async () => {
    mockApi({
      'POST /api/public/complaints/track': () => ({
        status: 429,
        body: { code: 'TRACKING_LOCKED', retryAt: '2026-12-18T10:15:00.000Z' },
      }),
    });
    const { user } = renderRoute('/complaints/track');
    await lookUp(user, 'CMP-2026-00001256', 'AAAA-AAAA');
    expect(await screen.findByRole('alert')).toHaveTextContent(/try again after 13:15/);
  });
});
