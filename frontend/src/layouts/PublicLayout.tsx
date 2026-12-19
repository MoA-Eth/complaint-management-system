import { useTranslation } from 'react-i18next';
import { Link, Outlet } from 'react-router';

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

export function PublicLayout() {
  const { t } = useTranslation();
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
        </div>
      </header>

      <main
        id="main-content"
        tabIndex={-1}
        className="page-width w-full flex-1 py-8 outline-none sm:py-12"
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
