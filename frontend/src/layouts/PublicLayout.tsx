import { useQueryClient } from '@tanstack/react-query';
import { useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, Outlet, useMatches } from 'react-router';
import type { Me } from '@/api/auth';
import { ME_KEY } from '@/api/keys';
import { Icon } from '@/components/staff/Icon';
import { LanguageSwitcher } from '@/components/ui/LanguageSwitcher';
import { storedLanguage } from '@/i18n';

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

/**
 * Way in for Ministry staff. It reads the session only from the cache, so public visitors never
 * trigger a sign-in check; /app/login sends anyone already signed in on to the workspace.
 */
/** A small outlined button: green text and a light edge that turns green on hover. */
const staffLinkClass =
  'border-line bg-surface hover:border-brand inline-flex h-10 items-center gap-2 rounded-[var(--radius-control)] ' +
  'border px-3.5 text-base font-semibold whitespace-nowrap !text-brand !no-underline transition-colors ' +
  'hover:bg-[#f2f8f4] hover:!text-brand-dark focus-visible:!border-ink focus-visible:!bg-focus focus-visible:!text-ink';

function StaffLink() {
  const { t } = useTranslation();
  const me = useQueryClient().getQueryData<Me | null>(ME_KEY);
  return me ? (
    <Link to="/app" className={staffLinkClass}>
      <Icon name="dashboard" className="size-4" />
      {t('header.staffWorkspace')}
    </Link>
  ) : (
    <Link to="/app/login" className={staffLinkClass}>
      <Icon name="lock" className="size-4" />
      {t('header.staffSignIn')}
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
      <header className="border-brand bg-surface border-b-8">
        <div className="page-width flex flex-wrap items-center gap-x-6 gap-y-2 py-3">
          <Link to="/" className="!text-ink flex items-center gap-3 no-underline hover:underline">
            <img src="/moa-logo.png" alt="" width={44} height={44} className="size-11" />
            <span className="leading-tight">
              <span className="block text-sm sm:text-base">{t('common.ministry')}</span>
              <span className="block text-lg font-bold sm:text-2xl">{t('common.serviceName')}</span>
            </span>
          </Link>
          <LanguageSwitcher />
          <StaffLink />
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

      <footer className="border-rule bg-surface-muted border-t">
        <div className="page-width text-ink-muted py-6 text-base sm:py-8">
          <p>{t('footer.about')}</p>
          <p className="mt-2">{t('footer.privacy')}</p>
        </div>
      </footer>
    </div>
  );
}
