import { Link } from 'react-router';

export function NotFoundPage() {
  return (
    <main className="mx-auto max-w-3xl px-6 py-10">
      <h1 className="text-2xl font-bold">Page not found</h1>
      <Link to="/" className="mt-4 inline-block text-emerald-700 underline">
        Go to the home page
      </Link>
    </main>
  );
}
