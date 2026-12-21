import { useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import type { Me } from '@/api/auth';
import { ME_KEY } from '@/api/keys';

const footerLinkClass =
  '!text-ink-muted !no-underline hover:!text-brand-darker hover:!underline underline-offset-4 ' +
  'focus-visible:!bg-focus focus-visible:!text-ink focus-visible:outline-none';

// Read once: a footer year that changed mid-visit would be odd anyway.
const YEAR = new Date().getFullYear();

/** One quiet row: the service and copyright on the left, the main links on the right. */
export function PublicFooter() {
  const { t } = useTranslation();
  // Read only from the cache, so public visitors never trigger a sign-in check.
  const me = useQueryClient().getQueryData<Me | null>(ME_KEY);
  const links = [
    { to: '/complaints/new', label: t('header.report') },
    { to: '/complaints/track', label: t('home.track') },
    me
      ? { to: '/app', label: t('footer.staffWorkspace') }
      : { to: '/app/login', label: t('footer.staffLink') },
  ];
  return (
    <footer className="border-line bg-surface border-t">
      <div className="wide-width flex flex-col gap-3 py-5 text-sm md:flex-row md:items-center md:justify-between">
        <p>
          <span className="text-ink text-base font-bold">{t('header.title')}</span>
          <span className="text-ink-muted"> · {t('footer.rights', { year: YEAR })}</span>
        </p>
        <nav aria-label={t('footer.quickLinks')}>
          <ul className="flex flex-wrap gap-x-6 gap-y-2">
            {links.map((link) => (
              <li key={link.to}>
                <Link to={link.to} className={footerLinkClass}>
                  {link.label}
                </Link>
              </li>
            ))}
            <li className="text-ink-muted">{t('footer.channels')}</li>
          </ul>
        </nav>
      </div>
    </footer>
  );
}
