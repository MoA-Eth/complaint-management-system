import { landingPath } from '@/features/staff/permissions';
import { useQueryClient } from '@tanstack/react-query';
import { type ReactNode, useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, NavLink, Outlet, useMatches } from 'react-router';
import type { Me } from '@/api/auth';
import { ME_KEY } from '@/api/keys';
import { LanguageSwitcher } from '@/components/ui/LanguageSwitcher';
import { showLanguage, storedLanguage } from '@/i18n';
import { PublicFooter } from './PublicFooter';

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

function NavIcon({ children }: { children: ReactNode }) {
  return (
    <svg
      aria-hidden
      viewBox="0 0 24 24"
      className="hidden size-5 shrink-0 xl:block"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      {children}
    </svg>
  );
}

/** The header's main links, each with its icon; the one for the page in view is green and underlined. */
const NAV = [
  {
    to: '/',
    label: 'header.home',
    icon: <path d="M3 11l9-7 9 7v9a1 1 0 01-1 1h-5v-6H9v6H4a1 1 0 01-1-1z" />,
  },
  {
    to: '/complaints/new/tip',
    label: 'header.tip',
    icon: (
      <path d="M9 18h6M10 21h4M12 3a6 6 0 00-3.5 10.9c.6.5 1 1.2 1 2.1h5c0-.9.4-1.6 1-2.1A6 6 0 0012 3z" />
    ),
  },
  {
    to: '/complaints/track',
    label: 'header.track',
    icon: <path d="M5 20v-6M10 20V9M15 20v-7M20 20V5" />,
  },
] as const;

const navClass =
  'relative inline-flex min-h-[4.75rem] items-center gap-2 px-2 text-[0.9375rem] xl:px-3 font-semibold ' +
  'whitespace-nowrap !no-underline transition-colors after:absolute after:inset-x-2 after:bottom-3.5 xl:after:inset-x-3 ' +
  'after:h-[3px] after:rounded-full focus-visible:!bg-focus focus-visible:!text-ink focus-visible:outline-none';

/**
 * Staff sign in from the header; signed-in staff go straight to their workspace. Read only from the
 * cache, so public visitors never trigger a sign-in check.
 */
function SignInLink() {
  const { t } = useTranslation();
  const me = useQueryClient().getQueryData<Me | null>(ME_KEY);
  return (
    <Link
      to={me ? landingPath() : '/login'}
      className={
        // Phones: a quiet outline, so the reporter's own buttons stand out; the full green button from sm.
        'border-line hover:border-brand !text-brand-dark inline-flex min-h-11 items-center gap-2 rounded-[var(--radius-control)] border ' +
        'sm:bg-brand sm:hover:bg-brand-dark px-3 text-[0.9375rem] font-semibold whitespace-nowrap !no-underline transition-colors sm:border-transparent sm:px-5 sm:!text-white ' +
        'focus-visible:!bg-focus focus-visible:!text-ink focus-visible:outline-none'
      }
    >
      <svg
        aria-hidden
        viewBox="0 0 24 24"
        className="hidden size-5 shrink-0 sm:block"
        fill="currentColor"
      >
        <circle cx="12" cy="8" r="4.5" />
        <path d="M3.5 21c.8-4.4 4.2-7 8.5-7s7.7 2.6 8.5 7z" />
      </svg>
      {me ? t('header.workspace') : t('header.signIn')}
    </Link>
  );
}

export function PublicLayout() {
  const { t, i18n } = useTranslation();
  // Coming back from the staff workspace (always English): restore the visitor's choice.
  useEffect(() => {
    const chosen = storedLanguage();
    if (i18n.language !== chosen) void showLanguage(chosen);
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
      <header className="border-line bg-surface border-b">
        <div className="wide-width flex min-h-16 items-center gap-2 sm:min-h-[4.75rem] sm:gap-4">
          <Link to="/" className="!text-ink flex min-w-0 items-center gap-2 no-underline sm:gap-3">
            <img
              src="/moa-logo.png"
              alt=""
              width={56}
              height={56}
              className="size-9 shrink-0 min-[360px]:size-10 sm:size-14"
            />
            <span className="min-w-0 leading-tight">
              <span className="text-ink block text-[0.8125rem] font-bold text-balance min-[360px]:text-[0.9375rem] sm:text-[1.25rem] sm:whitespace-nowrap">
                {t('common.ministry')}
              </span>
              <span className="text-ink-muted hidden text-[0.9375rem] whitespace-nowrap sm:block">
                {t('header.title')}
              </span>
            </span>
          </Link>
          <div className="ml-auto flex shrink-0 items-center gap-1 sm:gap-3">
            <nav
              aria-label={t('header.nav')}
              className="hidden items-center gap-1 lg:flex xl:mr-3 xl:gap-3"
            >
              {NAV.map((item) => (
                <NavLink
                  key={item.to}
                  to={item.to}
                  end={item.to === '/'}
                  className={({ isActive }) =>
                    `${navClass} ${isActive ? 'after:bg-brand !text-brand' : 'hover:after:bg-brand/30 hover:!text-brand !text-[#33413a]'}`
                  }
                >
                  <NavIcon>{item.icon}</NavIcon>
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
            ? 'flex w-full flex-1 flex-col outline-none'
            : 'page-width w-full flex-1 py-8 outline-none sm:py-12'
        }
      >
        <Outlet />
      </main>

      <PublicFooter />
    </div>
  );
}
