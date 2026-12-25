import { useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { isRouteErrorResponse, Link, useRouteError } from 'react-router';

const RELOADED_AT = 'cms.reloadedForUpdate';

/**
 * After a new version is deployed, a tab opened before it asks for page files that no longer
 * exist. Reloading picks up the new version; once only, so a real outage cannot loop.
 */
function isStaleVersion(error: unknown): boolean {
  return (
    error instanceof Error &&
    /dynamically imported module|Importing a module script failed|Failed to load module script|Unable to preload CSS/i.test(
      error.message,
    )
  );
}

function reloadOnceForUpdate(): boolean {
  const last = Number(sessionStorage.getItem(RELOADED_AT) ?? 0);
  if (Date.now() - last < 30_000) return false;
  sessionStorage.setItem(RELOADED_AT, String(Date.now()));
  window.location.reload();
  return true;
}

/**
 * Shown when a page fails to render or load, instead of a blank screen. `nested` is used inside
 * a layout, so the header or the staff menu stays and only the page area shows the problem.
 */
export function RouteErrorPage({
  nested = false,
  home = '/',
}: {
  nested?: boolean;
  home?: string;
}) {
  const { t } = useTranslation();
  const error = useRouteError();
  const notFound = isRouteErrorResponse(error) && error.status === 404;
  const stale = isStaleVersion(error);

  useEffect(() => {
    if (stale && reloadOnceForUpdate()) return;
    if (!notFound) console.error('A page failed', error);
  }, [error, notFound, stale]);

  const Wrapper = nested ? 'div' : 'main';
  return (
    <Wrapper
      className={`bg-page flex flex-1 items-start justify-center px-4 py-10 sm:py-16 ${nested ? '' : 'min-h-screen'}`}
    >
      <div className="border-line-soft bg-surface w-full max-w-lg rounded-[var(--radius-card)] border p-6 text-center shadow-[0_1px_3px_rgba(16,24,40,0.06)] sm:p-8">
        <h1 className="text-2xl leading-tight font-bold">
          {notFound ? t('notFound.title') : t('error.title')}
        </h1>
        <p className="text-ink-muted mt-3">
          {notFound ? t('notFound.body') : stale ? t('error.updated') : t('error.body')}
        </p>
        <div className="mt-6 flex flex-wrap justify-center gap-3">
          <Link
            to={home}
            className="border-line bg-surface !text-brand inline-flex min-h-11 items-center rounded-[var(--radius-control)] border px-5 font-semibold !no-underline"
          >
            {t('error.home')}
          </Link>
          {!notFound && (
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="border-brand bg-brand inline-flex min-h-11 cursor-pointer items-center rounded-[var(--radius-control)] border px-5 font-semibold text-white"
            >
              {t('error.reload')}
            </button>
          )}
        </div>
      </div>
    </Wrapper>
  );
}
