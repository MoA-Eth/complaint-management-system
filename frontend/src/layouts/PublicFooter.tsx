import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';

// Read once: a footer year that changed mid-visit would be odd anyway.
const YEAR = new Date().getFullYear();

const footerLink =
  '!text-white !no-underline hover:!underline underline-offset-4 ' +
  'focus-visible:!bg-focus focus-visible:!text-ink focus-visible:outline-none';

/** Dark green: the Ministry and the Republic, the copyright and the main links. */
export function PublicFooter() {
  const { t } = useTranslation();
  const links = [
    { to: '/', label: t('header.home') },
    { to: '/complaints/new/complaint', label: t('header.complaint') },
    { to: '/complaints/new/tip', label: t('header.tip') },
    { to: '/complaints/track', label: t('header.track') },
  ];
  return (
    <footer className="bg-brand-dark relative overflow-hidden text-white">
      <svg
        aria-hidden
        viewBox="0 0 120 120"
        className="pointer-events-none absolute right-0 bottom-0 hidden h-full w-auto min-[1400px]:block"
      >
        <path d="M120 18 C78 22 52 52 58 104 C96 98 120 64 120 18z" fill="#4caf3f" />
        <path d="M120 18 C96 46 74 76 58 104" stroke="#2f7d2a" strokeWidth="2" fill="none" />
        <path d="M94 120 C70 92 40 86 14 96 C30 118 64 128 94 120z" fill="#5bbd4a" />
        <path d="M94 120 C68 108 42 100 14 96" stroke="#2f7d2a" strokeWidth="2" fill="none" />
      </svg>
      <div className="wide-width relative flex flex-col gap-5 py-7 lg:flex-row lg:items-center lg:gap-0">
        <p className="flex shrink-0 items-center gap-3 lg:pr-6 xl:pr-10">
          <img src="/moa-logo.png" alt="" width={48} height={48} className="size-12" />
          <span className="leading-snug">
            <span className="block text-[1rem] font-semibold">{t('common.ministry')}</span>
            <span className="block text-[0.8125rem] text-white/85">{t('common.fdre')}</span>
          </span>
        </p>
        <p className="text-[0.875rem] text-white/90 lg:flex-1 lg:border-x lg:border-white/30 lg:px-6 lg:text-center xl:px-10">
          {t('footer.rights', { year: YEAR })}
        </p>
        <div className="flex flex-col gap-3 text-[0.875rem] sm:flex-row sm:flex-wrap sm:items-center sm:gap-x-6 lg:shrink-0 lg:pl-6 xl:pl-10">
          <nav aria-label={t('footer.quickLinks')}>
            <ul className="flex flex-wrap items-center gap-y-1">
              {links.map((link, index) => (
                <li key={link.to} className="flex items-center">
                  {index > 0 && (
                    <span aria-hidden className="px-2.5 text-white/40">
                      |
                    </span>
                  )}
                  <Link to={link.to} className={footerLink}>
                    {link.label}
                  </Link>
                </li>
              ))}
            </ul>
          </nav>
        </div>
      </div>
    </footer>
  );
}
