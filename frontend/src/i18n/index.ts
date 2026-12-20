import { createInstance } from 'i18next';
import { initReactI18next } from 'react-i18next';
import am from './locales/am.json';
import en from './locales/en.json';

/**
 * Every user-facing string goes through i18n. English is complete; Amharic covers the public
 * pages (start page, complaint form, confirmation and tracking). Anything not translated yet, such
 * as the staff workspace, falls back to English.
 */
export const resources = { en: { translation: en }, am: { translation: am } } as const;

export const LANGUAGES = ['en', 'am'] as const;
export type Language = (typeof LANGUAGES)[number];

const STORAGE_KEY = 'cms.language';

const isLanguage = (value: unknown): value is Language =>
  typeof value === 'string' && (LANGUAGES as readonly string[]).includes(value);

/** The language the visitor chose on this device, if any (storage can be blocked). */
export function storedLanguage(): Language {
  try {
    const value = globalThis.localStorage?.getItem(STORAGE_KEY);
    return isLanguage(value) ? value : 'en';
  } catch {
    return 'en';
  }
}

const i18n = createInstance();
void i18n.use(initReactI18next).init({
  resources,
  lng: storedLanguage(),
  fallbackLng: 'en',
  interpolation: { escapeValue: false }, // React already escapes output.
});

// Screen readers pick the voice, and browsers the hyphenation and fonts, from <html lang>.
const syncDocumentLanguage = (language: string) => {
  if (typeof document !== 'undefined') document.documentElement.lang = language;
};
syncDocumentLanguage(i18n.language);
i18n.on('languageChanged', syncDocumentLanguage);

/** Switches language and remembers the choice on this device. */
export function chooseLanguage(language: Language): void {
  try {
    globalThis.localStorage?.setItem(STORAGE_KEY, language);
  } catch {
    // Private browsing: the choice lasts for this visit only.
  }
  void i18n.changeLanguage(language);
}

export default i18n;
