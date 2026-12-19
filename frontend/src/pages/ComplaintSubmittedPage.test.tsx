import { screen } from '@testing-library/react';
import { renderRoute } from '@/test/render';

describe('Complaint submitted', () => {
  it('does not show anything after a reload, so the tracking code cannot be seen again', async () => {
    renderRoute('/complaints/submitted');
    expect(
      await screen.findByRole('heading', { name: 'This page is no longer available' }),
    ).toBeInTheDocument();
    expect(screen.queryByTestId('tracking-code')).not.toBeInTheDocument();
  });
});
