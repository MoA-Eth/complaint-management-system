import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import { Icon, type IconName } from '@/components/staff/Icon';

/**
 * How the public can reach the complaints office. Only the address is filled in: add the official
 * phone number and email here when the Ministry confirms them, and they appear in the footer.
 */
const CONTACT: { icon: IconName; key: 'address'; href?: string }[] = [
  { icon: 'mapPin', key: 'address' },
  // Then add 'phone' and 'email' to the key type, and footer.contact.phone / .email to both
  // language files, e.g. { icon: 'phone', key: 'phone', href: 'tel:+251…' }.
];

const footerLinkClass =
  'inline-flex items-center gap-1 !text-brand underline underline-offset-4 hover:decoration-2 hover:!text-brand-dark ' +
  'focus-visible:!bg-focus focus-visible:!text-ink focus-visible:no-underline focus-visible:outline-none';

// Read once: a footer year that changed mid-visit would be odd anyway.
const YEAR = new Date().getFullYear();

/** The light green footer with the Ministry, links and contact details. */
export function PublicFooter() {
  const { t } = useTranslation();
  const links = [
    { to: '/complaints/new', label: t('home.start') },
    { to: '/complaints/track', label: t('home.alreadyLink') },
    { to: '/app/login', label: t('footer.staffLink') },
  ];
  return (
    <footer>
      <div className="text-ink relative overflow-hidden border-t border-[#cfe0d5] bg-[#eaf4ed]">
        <div className="wide-width grid gap-6 py-6 md:grid-cols-2 lg:grid-cols-[1.4fr_1fr_1.2fr_1.2fr] lg:gap-0">
          <div className="flex items-start gap-5 lg:border-r lg:border-[#cfe0d5] lg:pr-8">
            <img
              src="/moa-logo.png"
              alt=""
              width={80}
              height={80}
              className="size-16 shrink-0 sm:size-20"
            />
            <div>
              <p className="text-lg font-bold">{t('common.ministry')}</p>
              <p>{t('common.country')}</p>
              <p className="text-ink-muted mt-3 text-sm">{t('footer.tagline')}</p>
            </div>
          </div>

          <nav aria-labelledby="footer-links" className="lg:border-r lg:border-[#cfe0d5] lg:px-8">
            <h2 id="footer-links" className="text-lg font-bold">
              {t('footer.quickLinks')}
            </h2>
            <ul className="mt-3 space-y-2">
              {links.map((link) => (
                <li key={link.to}>
                  <Link to={link.to} className={footerLinkClass}>
                    {link.label}
                    <Icon name="chevronRight" className="size-4" />
                  </Link>
                </li>
              ))}
            </ul>
          </nav>

          <div className="lg:border-r lg:border-[#cfe0d5] lg:px-8">
            <h2 className="text-lg font-bold">{t('footer.contactTitle')}</h2>
            <ul className="mt-3 space-y-3">
              {CONTACT.map((item) => (
                <li key={item.key} className="flex items-center gap-3">
                  <Icon name={item.icon} className="text-brand size-5" />
                  {item.href ? (
                    <a href={item.href} className={footerLinkClass}>
                      {t(`footer.contact.${item.key}`)}
                    </a>
                  ) : (
                    <span>{t(`footer.contact.${item.key}`)}</span>
                  )}
                </li>
              ))}
            </ul>
          </div>

          <div className="flex items-center gap-4 lg:pl-8">
            <svg
              aria-hidden
              viewBox="0 0 48 48"
              className="text-brand size-14 shrink-0"
              fill="none"
              stroke="currentColor"
              strokeWidth="3"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <path d="M24 5l15 6v11c0 10-6.5 17-15 21-8.5-4-15-11-15-21V11z" />
              <path d="M17 24l5 5 9-10" />
            </svg>
            <p className="text-lg font-semibold">{t('footer.confidential')}</p>
          </div>
        </div>
        <svg
          aria-hidden
          viewBox="0 0 200 120"
          className="pointer-events-none absolute right-0 bottom-0 hidden h-24 w-40 opacity-40 lg:block"
        >
          <path d="M200 20C120 40 60 80 30 120" stroke="#7cc243" strokeWidth="6" fill="none" />
          <path d="M200 45C135 62 85 92 62 120" stroke="#7cc243" strokeWidth="6" fill="none" />
          <path d="M200 70C150 84 112 104 96 120" stroke="#7cc243" strokeWidth="6" fill="none" />
        </svg>
      </div>

      <div className="text-ink-muted border-t border-[#cfe0d5] bg-[#dfeee4] text-sm">
        <div className="wide-width py-4">
          <p>{t('footer.rights', { year: YEAR })}</p>
        </div>
      </div>
    </footer>
  );
}
