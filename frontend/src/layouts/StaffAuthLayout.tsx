import { useTranslation } from 'react-i18next';
import { Outlet } from 'react-router';

/** Sign-in and first-password pages: no menu, just the service name and a narrow column. */
export function StaffAuthLayout() {
  const { t } = useTranslation();
  return (
    <div className="bg-page flex min-h-screen flex-col text-base">
      <a
        href="#main-content"
        className="focus:bg-focus focus:text-ink sr-only focus:not-sr-only focus:block focus:p-3"
      >
        {t('common.skipToContent')}
      </a>
      <div aria-hidden className="flex h-1">
        <span className="bg-logo-yellow flex-1" />
        <span className="bg-logo-green flex-1" />
        <span className="bg-logo-blue flex-1" />
      </div>
      <header className="bg-surface shadow-[0_1px_0_var(--color-line-soft)]">
        <div className="mx-auto flex max-w-xl items-center gap-3 px-4 py-3">
          <img src="/moa-logo.png" alt="" width={44} height={44} className="size-11" />
          <span className="leading-tight">
            <span className="text-ink-muted block text-sm">{t('common.ministry')}</span>
            <span className="block text-lg font-bold">
              {t('common.serviceName')}: {t('staffNav.workspace')}
            </span>
          </span>
        </div>
      </header>
      <main id="main-content" tabIndex={-1} className="flex-1 px-4 py-8 outline-none sm:py-12">
        <div className="bg-surface mx-auto max-w-xl rounded-[var(--radius-card)] p-5 shadow-[0_1px_3px_rgba(25,33,43,0.08)] sm:p-8">
          <Outlet />
        </div>
      </main>
    </div>
  );
}
