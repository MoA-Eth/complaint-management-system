import { screen, within } from '@testing-library/react';
import i18n from '@/i18n';
import { categoriesFixture, mockApi, renderRoute, workUnitsFixture } from '@/test/render';

describe('language switcher', () => {
  afterEach(async () => {
    vi.unstubAllGlobals();
    localStorage.clear();
    await i18n.changeLanguage('en');
  });

  it('switches the start page and the form to Amharic, and remembers the choice', async () => {
    mockApi({
      'GET /api/public/categories': () => ({ status: 200, body: categoriesFixture }),
      'GET /api/public/work-units': () => ({ status: 200, body: workUnitsFixture }),
    });
    const { user } = renderRoute('/');
    await user.click(screen.getByRole('button', { name: 'Language: English' }));
    const menu = await screen.findByRole('menu', { name: /Language/ });
    expect(within(menu).getByRole('menuitemradio', { name: 'English' })).toHaveAttribute(
      'aria-checked',
      'true',
    );

    await user.click(within(menu).getByRole('menuitemradio', { name: 'አማርኛ' }));
    expect(
      await screen.findByRole('heading', { level: 1, name: 'ቅሬታ ያቅርቡ። ሂደቱን ይከታተሉ።' }),
    ).toBeInTheDocument();
    expect(document.documentElement.lang).toBe('am');
    expect(localStorage.getItem('cms.language')).toBe('am');

    await user.click(screen.getAllByRole('link', { name: 'ሪፖርት ያቅርቡ' })[0]);
    await user.click(await screen.findByRole('link', { name: /ቅሬታ ያቅርቡ/ }));
    // Types come in Amharic from the API where translated, English otherwise.
    expect(await screen.findByRole('checkbox', { name: 'ጉቦ መጠየቅ ወይም መቀበል' })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'ቀጥል' }));
    expect(within(screen.getByRole('alert')).getByText('ችግር አለ')).toBeInTheDocument();
  });

  it('keeps the staff workspace in English', async () => {
    localStorage.setItem('cms.language', 'am');
    await i18n.changeLanguage('am');
    mockApi({ 'GET /api/auth/me': () => ({ status: 401, body: { code: 'UNAUTHENTICATED' } }) });
    renderRoute('/app/login');
    expect(await screen.findByRole('button', { name: 'Sign in' })).toBeInTheDocument();
  });
});
