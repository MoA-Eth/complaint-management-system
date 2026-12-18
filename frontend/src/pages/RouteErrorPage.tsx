import { isRouteErrorResponse, Link, useRouteError } from 'react-router';

/** Shown when a page fails to render or load, instead of a blank screen. */
export function RouteErrorPage() {
  const error = useRouteError();
  const notFound = isRouteErrorResponse(error) && error.status === 404;

  return (
    <main className="mx-auto max-w-3xl px-6 py-10">
      <h1 className="text-2xl font-bold">{notFound ? 'Page not found' : 'Something went wrong'}</h1>
      <p className="mt-2 text-slate-600">
        {notFound
          ? 'Check the address and try again.'
          : 'Reload the page. If the problem continues, contact support.'}
      </p>
      <Link to="/" className="mt-4 inline-block text-emerald-700 underline">
        Go to the home page
      </Link>
    </main>
  );
}
