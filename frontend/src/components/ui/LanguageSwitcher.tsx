import { useTranslation } from 'react-i18next';
import { chooseLanguage, LANGUAGES } from '@/i18n';

/**
 * "English | አማርኛ". Each name is written in its own language, so people find theirs whatever
 * language the page is in.
 */
export function LanguageSwitcher() {
  const { t, i18n } = useTranslation();
  return (
    <nav aria-label={t('language.label')} className="ml-auto">
      <ul className="flex items-center gap-1 text-base">
        {LANGUAGES.map((language, index) => {
          const current = i18n.language === language;
          return (
            <li key={language} className="flex items-center gap-1">
              {index > 0 && (
                <span aria-hidden className="text-ink-muted">
                  |
                </span>
              )}
              <button
                type="button"
                lang={language}
                aria-current={current ? 'true' : undefined}
                onClick={() => chooseLanguage(language)}
                className={
                  'min-h-11 cursor-pointer px-2 underline-offset-4 ' +
                  'focus-visible:bg-focus focus-visible:text-ink focus-visible:outline-none ' +
                  (current ? 'font-bold' : 'text-link underline hover:decoration-2')
                }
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
