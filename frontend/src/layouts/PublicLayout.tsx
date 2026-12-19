import { useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { Link, Outlet, useMatches } from 'react-router';
import type { Me } from '@/api/auth';
import { ME_KEY } from '@/api/keys';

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
function StaffLink() {
  const { t } = useTranslation();
  const me = useQueryClient().getQueryData<Me | null>(ME_KEY);
  return me ? (
    <Link to="/app" className="ml-auto text-base">
      {t('header.staffWorkspace')}
    </Link>
  ) : (
    <Link to="/app/login" className="ml-auto text-base">
      {t('header.staffSignIn')}
    </Link>
  );
}

export function PublicLayout() {
  const { t } = useTranslation();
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
