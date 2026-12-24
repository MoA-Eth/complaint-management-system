import { screen, within } from '@testing-library/react';
import { mockApi, teamLead, ok, renderRoute, requestedUrls } from '@/test/render';
import { presetRange } from './ReportsPage';

const summary = {
  from: '2026-12-01',
  to: '2026-12-19',
  filters: [],
  totals: { received: 40, open: 25, resolved: 10, rejected: 5, anonymous: 12, sensitive: 38 },
  averageDaysToClose: 4.5,
  cases: [],
  casesTotal: 0,
  generatedAt: '2026-12-19T06:00:00.000Z',
};

describe('report periods', () => {
  it('works out calendar months, quarters and years', () => {
    expect(presetRange('thisMonth', '2026-12-19')).toEqual({
      from: '2026-12-01',
      to: '2026-12-19',
    });
    expect(presetRange('lastMonth', '2026-01-10')).toEqual({
      from: '2025-12-01',
      to: '2025-12-31',
    });
    expect(presetRange('lastQuarter', '2026-12-19')).toEqual({
      from: '2026-07-01',
      to: '2026-09-30',
    });
    expect(presetRange('lastQuarter', '2026-02-03')).toEqual({
      from: '2025-10-01',
      to: '2025-12-31',
    });
    expect(presetRange('thisYear', '2026-12-19')).toEqual({ from: '2026-01-01', to: '2026-12-19' });
  });
});

describe('reports page', () => {
  it('shows the counts for the chosen period', async () => {
    const fetchMock = mockApi({
      'GET /api/auth/me': ok(teamLead),
      'GET /api/staff/reports/summary': ok(summary),
    });
    renderRoute('/reports?from=2026-12-01&to=2026-12-19');

    expect(
      await screen.findByRole('heading', {
        name: 'EthicsPoint reports received 1 December 2026 to 19 December 2026',
      }),
    ).toBeInTheDocument();
    // The tiles' labels; the table below repeats them in header cells.
    const tile = (label: string) => screen.getByText(label, { selector: 'p' }).parentElement!;
    expect(within(tile('Still open')).getByText('25')).toBeInTheDocument();
    expect(within(tile('Still open')).getByText('63% of received')).toBeInTheDocument();
    expect(within(tile('Average days to close')).getByText('4.5 days')).toBeInTheDocument();
    expect(requestedUrls(fetchMock)).toContain(
      '/api/staff/reports/summary?from=2026-12-01&to=2026-12-19',
    );
    expect(screen.getByRole('link', { name: 'Reports' })).toHaveAttribute('aria-current', 'page');
    expect(screen.getByRole('button', { name: 'Download CSV' })).toBeEnabled();
  });

  it('asks for a "To" date on or after the "From" date', async () => {
    const fetchMock = mockApi({ 'GET /api/auth/me': ok(teamLead) });
    renderRoute('/reports?from=2026-12-10&to=2026-12-01');

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'The “To” date must be on or after the “From” date.',
    );
    expect(screen.getByRole('button', { name: 'Download CSV' })).toBeDisabled();
    expect(requestedUrls(fetchMock).some((url) => url.includes('/reports/'))).toBe(false);
  });
});
