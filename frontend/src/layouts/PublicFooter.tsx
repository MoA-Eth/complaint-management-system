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
  '!text-brand underline underline-offset-4 hover:decoration-2 hover:!text-brand-dark ' +
  'focus-visible:!bg-focus focus-visible:!text-ink focus-visible:no-underline focus-visible:outline-none';

// Read once: a footer year that changed mid-visit would be odd anyway.
const YEAR = new Date().getFullYear();

/** A short light green footer: the Ministry, the main links, contact details and the copyright. */
export function PublicFooter() {
  const { t } = useTranslation();
  const links = [
    { to: '/complaints/new', label: t('header.report') },
    { to: '/complaints/track', label: t('home.track') },
    { to: '/app/login', label: t('footer.staffLink') },
  ];
  return (
    <footer className="text-ink border-t border-[#cfe0d5] bg-[#eaf4ed]">
      <div className="wide-width flex flex-col gap-4 py-5 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex items-center gap-3">
          <img src="/moa-logo.png" alt="" width={40} height={40} className="size-10 shrink-0" />
          <div className="leading-tight">
            <p className="font-bold">{t('common.ministry')}</p>
            <p className="text-ink-muted text-sm">{t('footer.confidential')}</p>
          </div>
        </div>

        <nav aria-label={t('footer.quickLinks')}>
          <ul className="flex flex-wrap gap-x-5 gap-y-2">
            {links.map((link) => (
              <li key={link.to}>
                <Link to={link.to} className={footerLinkClass}>
                  {link.label}
                </Link>
              </li>
            ))}
          </ul>
        </nav>

        <ul className="space-y-1">
          {CONTACT.map((item) => (
            <li key={item.key} className="flex items-center gap-2">
              <Icon name={item.icon} className="text-brand size-5 shrink-0" />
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
      <div className="text-ink-muted border-t border-[#cfe0d5] bg-[#dfeee4] text-sm">
        <p className="wide-width py-3">{t('footer.rights', { year: YEAR })}</p>
      </div>
    </footer>
  );
}
