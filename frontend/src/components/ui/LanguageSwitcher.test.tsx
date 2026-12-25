import { screen, within } from '@testing-library/react';
import i18n from '@/i18n';
import { categoriesFixture, mockApi, renderRoute, workUnitsFixture } from '@/test/render';

describe('language switcher', () => {
  afterEach(async () => {
    vi.unstubAllGlobals();
    localStorage.clear();
    await i18n.changeLanguage('en');
  });

  it('defaults the public landing page to Amharic', async () => {
    localStorage.clear();
    await i18n.changeLanguage('en');
    renderRoute('/');
    expect(
      await screen.findByRole('heading', { level: 1, name: 'ለሚኒስቴሩ ጥቆማ ይስጡ' }),
    ).toBeInTheDocument();
    expect(document.documentElement.lang).toBe('am');
  });

  it('switches the start page and the form to Amharic, and remembers the choice', async () => {
    localStorage.setItem('cms.language', 'en');
    await i18n.changeLanguage('en');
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
      await screen.findByRole('heading', { level: 1, name: 'ለሚኒስቴሩ ጥቆማ ይስጡ' }),
    ).toBeInTheDocument();
    expect(document.documentElement.lang).toBe('am');
    expect(localStorage.getItem('cms.language')).toBe('am');
  });

  it('keeps the staff workspace in English', async () => {
    localStorage.setItem('cms.language', 'am');
    await i18n.changeLanguage('am');
    mockApi({ 'GET /api/auth/me': () => ({ status: 401, body: { code: 'UNAUTHENTICATED' } }) });
    renderRoute('/login');
    expect(await screen.findByRole('button', { name: 'Sign in' })).toBeInTheDocument();
  });
});
