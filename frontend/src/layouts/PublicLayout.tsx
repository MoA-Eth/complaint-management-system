import { useQueryClient } from '@tanstack/react-query';
import { useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, NavLink, Outlet, useMatches } from 'react-router';
import type { Me } from '@/api/auth';
import { ME_KEY } from '@/api/keys';
import { LanguageSwitcher } from '@/components/ui/LanguageSwitcher';
import { storedLanguage } from '@/i18n';
import { PublicFooter } from './PublicFooter';

/** The three bands of the MoA logo, as a thin stripe across the top of every page. */
function BrandStripe() {
  return (
    <div aria-hidden className="flex h-1.5">
      <span className="bg-logo-yellow flex-1" />
      <span className="bg-logo-green flex-1" />
      <span className="bg-logo-blue flex-1" />
    </div>
  );
}

/** Pages that draw their own full-width bands mark their route with handle: { fullBleed: true }. */
function useFullBleed(): boolean {
  return useMatches().some(
    (match) =>
      typeof match.handle === 'object' &&
      match.handle !== null &&
      'fullBleed' in match.handle &&
      match.handle.fullBleed === true,
  );
}

/** The header's main links; the one for the page in view gets a light green tint. */
const NAV = [
  { to: '/', label: 'header.home' },
  { to: '/complaints/new/complaint', label: 'header.complaint' },
  { to: '/complaints/new/tip', label: 'header.tip' },
  { to: '/complaints/track', label: 'header.track' },
] as const;

const navClass =
  'inline-flex min-h-10 items-center rounded-[var(--radius-control)] px-3 text-base whitespace-nowrap ' +
  '!no-underline transition-colors hover:bg-[#f2f8f4] ' +
  'focus-visible:!bg-focus focus-visible:!text-ink focus-visible:outline-none';

/**
 * Staff sign in from the header; signed-in staff go straight to their workspace. Read only from the
 * cache, so public visitors never trigger a sign-in check.
 */
function SignInLink() {
  const { t } = useTranslation();
  const me = useQueryClient().getQueryData<Me | null>(ME_KEY);
  return (
    <Link
      to={me ? '/dashboard' : '/login'}
      className={
        'border-brand !text-brand-darker inline-flex min-h-10 items-center rounded-[var(--radius-control)] ' +
        'border px-2 text-base font-semibold whitespace-nowrap !no-underline transition-colors sm:px-3 ' +
        'focus-visible:!bg-focus focus-visible:!text-ink hover:bg-[#f2f8f4] focus-visible:outline-none'
      }
    >
      {me ? t('header.workspace') : t('header.signIn')}
    </Link>
  );
}

export function PublicLayout() {
  const { t, i18n } = useTranslation();
  // Coming back from the staff workspace (always English): restore the visitor's choice.
  useEffect(() => {
    const chosen = storedLanguage();
    if (i18n.language !== chosen) void i18n.changeLanguage(chosen);
  }, [i18n]);
  const fullBleed = useFullBleed();
  return (
    <div className="flex min-h-screen flex-col">
      <a
        href="#main-content"
        className="focus:bg-focus focus:text-ink sr-only focus:not-sr-only focus:block focus:p-3"
      >
        {t('common.skipToContent')}
      </a>
      <BrandStripe />
      <header className="border-line bg-surface border-b">
        <div className="wide-width flex min-h-16 items-center gap-2 py-2 sm:gap-4">
          <Link to="/" className="!text-ink flex items-center gap-2 no-underline sm:gap-3">
            <img src="/moa-logo.png" alt="" width={40} height={40} className="size-10" />
            <span className="leading-tight">
              <span className="text-brand-darker block text-base font-bold sm:text-lg sm:whitespace-nowrap">
                {t('header.title')}
              </span>
              <span className="text-ink-muted hidden text-sm sm:block">{t('common.ministry')}</span>
            </span>
          </Link>
          <div className="ml-auto flex items-center gap-1">
            <nav aria-label={t('header.nav')} className="hidden items-center gap-1 lg:flex">
              {NAV.map((item) => (
                <NavLink
                  key={item.to}
                  to={item.to}
                  end={item.to === '/'}
                  className={({ isActive }) =>
                    `${navClass} ${isActive ? '!text-brand-darker bg-[#e6f2ea] font-semibold' : '!text-ink-muted hover:!text-brand-darker'}`
                  }
                >
                  {t(item.label)}
                </NavLink>
              ))}
            </nav>
            <LanguageSwitcher />
            <SignInLink />
          </div>
        </div>
      </header>

      <main
        id="main-content"
        tabIndex={-1}
        className={
          fullBleed
            ? 'w-full flex-1 outline-none'
            : 'page-width w-full flex-1 py-8 outline-none sm:py-12'
        }
      >
        <Outlet />
      </main>

      <PublicFooter />
    </div>
  );
}
