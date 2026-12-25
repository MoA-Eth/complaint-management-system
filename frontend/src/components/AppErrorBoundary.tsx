import { Component, type ErrorInfo, type ReactNode } from 'react';

/**
 * The last safety net: catches anything that fails outside the pages (the router, the data or
 * translation setup), so the visitor never gets a blank screen. Its message is written here in
 * English and Amharic, because the part that failed may be the translations themselves.
 */
export class AppErrorBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  override state = { failed: false };

  static getDerivedStateFromError(): { failed: boolean } {
    return { failed: true };
  }

  override componentDidCatch(error: Error, info: ErrorInfo): void {
    console.error('The app stopped working', error, info.componentStack);
  }

  override render(): ReactNode {
    if (!this.state.failed) return this.props.children;
    return (
      <main className="bg-page flex min-h-screen items-center justify-center p-4">
        <div className="border-line-soft bg-surface w-full max-w-lg rounded-[var(--radius-card)] border p-6 text-center shadow-[0_1px_3px_rgba(16,24,40,0.06)] sm:p-8">
          <img src="/moa-logo.png" alt="" width={56} height={56} className="mx-auto size-14" />
          <h1 className="mt-5 text-2xl leading-tight font-bold">Sorry, something went wrong</h1>
          <p lang="am" className="mt-1 text-lg font-semibold">
            ይቅርታ፣ ችግር ተፈጥሯል
          </p>
          <p className="text-ink-muted mt-4">
            Reload the page to try again. If the problem continues, contact the Ministry.
          </p>
          <p lang="am" className="text-ink-muted mt-1">
            እንደገና ለመሞከር ገጹን ይጫኑ። ችግሩ ከቀጠለ ሚኒስቴሩን ያነጋግሩ።
          </p>
          <div className="mt-6 flex flex-wrap justify-center gap-3">
            <a
              href="/"
              className="border-line bg-surface !text-brand inline-flex min-h-11 items-center rounded-[var(--radius-control)] border px-5 font-semibold !no-underline"
            >
              Home · መነሻ
            </a>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="border-brand bg-brand inline-flex min-h-11 cursor-pointer items-center rounded-[var(--radius-control)] border px-5 font-semibold text-white"
            >
              Reload · እንደገና ጫን
            </button>
          </div>
        </div>
      </main>
    );
  }
}
