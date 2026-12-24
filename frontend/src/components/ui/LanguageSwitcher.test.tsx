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
      await screen.findByRole('heading', { level: 1, name: 'EthicsPoint እና ጥቆማ' }),
    ).toBeInTheDocument();
    expect(document.documentElement.lang).toBe('am');
    expect(localStorage.getItem('cms.language')).toBe('am');

    await user.click(screen.getAllByRole('link', { name: 'EthicsPoint' })[0]);
    // Types come in Amharic from the API where translated, English otherwise.
    expect(await screen.findByRole('checkbox', { name: 'ጉቦ መጠየቅ ወይም መቀበል' })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'ቀጥል' }));
    // The error shows on the field, in Amharic.
    expect(screen.queryByText('ችግር አለ')).not.toBeInTheDocument();
    expect(document.activeElement?.tagName).toBe('TEXTAREA');
  });

  it('keeps the staff workspace in English', async () => {
    localStorage.setItem('cms.language', 'am');
    await i18n.changeLanguage('am');
    mockApi({ 'GET /api/auth/me': () => ({ status: 401, body: { code: 'UNAUTHENTICATED' } }) });
    renderRoute('/login');
    expect(await screen.findByRole('button', { name: 'Sign in' })).toBeInTheDocument();
  });
});
