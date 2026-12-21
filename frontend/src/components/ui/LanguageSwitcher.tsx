import { useTranslation } from 'react-i18next';
import { Icon } from '@/components/staff/Icon';
import { chooseLanguage, LANGUAGES } from '@/i18n';

/**
 * The light look shared by every control in the public header (languages and Sign in): green
 * text, no border, a soft green tint on hover. Kept quiet so the page's own button stands out.
 */
export const headerControlClass =
  'inline-flex min-h-10 cursor-pointer items-center gap-1.5 rounded-[var(--radius-control)] px-2 sm:px-3 ' +
  'text-base font-semibold whitespace-nowrap !text-brand !no-underline transition-colors ' +
  'hover:bg-[#f2f8f4] hover:!text-brand-dark ' +
  'focus-visible:!bg-focus focus-visible:!text-ink focus-visible:outline-none';

/** A thin vertical rule between header controls. */
export function HeaderDivider() {
  return <span aria-hidden className="bg-line mx-0.5 h-6 w-px sm:mx-1" />;
}

/**
 * "English" and "አማርኛ"; the one in use has a light green tint. Each name is written in its own
 * language, so people find theirs whatever language the page is in.
 */
export function LanguageSwitcher() {
  const { t, i18n } = useTranslation();
  return (
    <nav aria-label={t('language.label')}>
      <ul className="flex items-center gap-1">
        <li aria-hidden className="text-brand pl-1">
          <Icon name="globe" className="size-5" />
        </li>
        {LANGUAGES.map((language, index) => {
          const current = i18n.language === language;
          return (
            <li key={language} className="flex items-center gap-1">
              {index > 0 && <HeaderDivider />}
              <button
                type="button"
                lang={language}
                aria-current={current ? 'true' : undefined}
                onClick={() => chooseLanguage(language)}
                className={`${headerControlClass} ${current ? '!text-brand-darker bg-[#e6f2ea]' : ''}`}
              >
                {t(`language.${language}`)}
              </button>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
