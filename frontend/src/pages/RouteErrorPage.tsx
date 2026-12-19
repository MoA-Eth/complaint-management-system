import { useTranslation } from 'react-i18next';
import { isRouteErrorResponse, Link, useRouteError } from 'react-router';

/** Shown when a page fails to render or load, instead of a blank screen. */
export function RouteErrorPage() {
  const { t } = useTranslation();
  const error = useRouteError();
  const notFound = isRouteErrorResponse(error) && error.status === 404;

  return (
    <main className="page-width py-10">
      <div className="max-w-2xl">
        <h1 className="heading-xl">{notFound ? t('notFound.title') : t('error.title')}</h1>
        <p className="mt-5">{notFound ? t('notFound.body') : t('error.body')}</p>
        <p className="mt-5">
          <Link to="/">{t('error.home')}</Link>
        </p>
      </div>
    </main>
  );
}
