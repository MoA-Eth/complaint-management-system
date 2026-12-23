import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';

/** A white card on the grey page of the public forms. */
export const publicCard =
  'border-line-soft bg-surface rounded-[var(--radius-card)] border shadow-[0_1px_3px_rgba(16,24,40,0.06)]';

/**
 * The top of a public form page: a pale green band with the way back home, the title, a lead and
 * anything below it (the form's steps). The page sets handle: { fullBleed: true } on its route.
 */
export function PublicPageBand({
  title,
  lead,
  children,
  compact = false,
}: {
  title: ReactNode;
  lead?: ReactNode;
  children?: ReactNode;
  compact?: boolean;
}) {
  const { t } = useTranslation();
  return (
    <div className="border-line-soft border-b bg-[linear-gradient(180deg,#eaf4ee,#f6faf7)]">
      <div className={`wide-width ${compact ? 'py-6 sm:py-8' : 'py-8 sm:py-10'}`}>
        <nav aria-label={t('submit.breadcrumb')}>
          <ol className="text-ink-muted flex flex-wrap items-center gap-2 text-sm">
            <li>
              <Link to="/" className="!text-ink-muted hover:!text-brand-darker no-underline">
                {t('header.home')}
              </Link>
            </li>
            <li aria-hidden>›</li>
            <li aria-current="page" className="text-ink font-semibold">
              {title}
            </li>
          </ol>
        </nav>
        <h1
          className={`text-ink mt-3 leading-tight font-bold ${compact ? 'text-[1.5rem] sm:text-[1.75rem]' : 'text-[1.875rem] tracking-tight sm:text-4xl'}`}
        >
          {title}
        </h1>
        {lead && (
          <p
            className={`text-ink-muted mt-3 max-w-3xl leading-relaxed ${compact ? 'text-sm' : 'text-[1.0625rem]'}`}
          >
            {lead}
          </p>
        )}
        {children}
      </div>
    </div>
  );
}
