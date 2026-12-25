import { createInstance } from 'i18next';
import { initReactI18next } from 'react-i18next';
import am from './locales/am.json';
import en from './locales/en.json';

/**
 * Every user-facing string goes through i18n. English is complete; Amharic covers the public
 * pages (start page, complaint form, confirmation and tracking). Afaan Oromo, Tigrinya, Somali and
 * Afar (the other federal working languages) cover the public pages as translators deliver them.
 * Anything not translated yet, such as the staff workspace, falls back to English.
 */
export const resources = { en: { translation: en }, am: { translation: am } } as const;

/** In the order the language menu lists them. */
export const LANGUAGES = ['en', 'am', 'om', 'ti', 'so', 'aa'] as const;
export type Language = (typeof LANGUAGES)[number];

/** Loaded only when chosen, so visitors who never pick them do not download them. */
const LAZY: Partial<Record<Language, () => Promise<{ default: Record<string, unknown> }>>> = {
  om: () => import('./locales/om.json'),
  ti: () => import('./locales/ti.json'),
  so: () => import('./locales/so.json'),
  aa: () => import('./locales/aa.json'),
};

/** Makes sure a language's strings are loaded before it is shown. */
async function loadLanguage(language: Language): Promise<void> {
  const load = LAZY[language];
  if (!load || i18n.hasResourceBundle(language, 'translation')) return;
  try {
    const strings = await load();
    i18n.addResourceBundle(language, 'translation', strings.default, true, true);
  } catch {
    // Offline or a failed download: the page stays usable in English.
  }
}

const STORAGE_KEY = 'cms.language';

export const isLanguage = (value: unknown): value is Language =>
  typeof value === 'string' && (LANGUAGES as readonly string[]).includes(value);

/** The language the visitor chose on this device, if any (storage can be blocked). */
export function storedLanguage(): Language {
  try {
    const value = globalThis.localStorage?.getItem(STORAGE_KEY);
    return isLanguage(value) ? value : 'am';
  } catch {
    return 'am';
  }
}

const i18n = createInstance();
const initial = storedLanguage();
void i18n
  .use(initReactI18next)
  .init({
    resources,
    // A lazily loaded language starts in English and switches once its strings arrive.
    lng: LAZY[initial] ? 'en' : initial,
    fallbackLng: 'en',
    partialBundledLanguages: true,
    interpolation: { escapeValue: false }, // React already escapes output.
  })
  .then(async () => {
    if (!LAZY[initial]) return;
    await loadLanguage(initial);
    await i18n.changeLanguage(initial);
  });

// Screen readers pick the voice, and browsers the hyphenation and fonts, from <html lang>.
const syncDocumentLanguage = (language: string) => {
  if (typeof document !== 'undefined') document.documentElement.lang = language;
};
syncDocumentLanguage(i18n.language);
i18n.on('languageChanged', syncDocumentLanguage);

/** Switches language and remembers the choice on this device. */
/** Shows the page in a language (loading it first if needed) without changing the saved choice. */
export function showLanguage(language: Language): Promise<unknown> {
  return loadLanguage(language).then(() => i18n.changeLanguage(language));
}

export function chooseLanguage(language: Language): void {
  try {
    globalThis.localStorage?.setItem(STORAGE_KEY, language);
  } catch {
    // Private browsing: the choice lasts for this visit only.
  }
  void showLanguage(language);
}

export default i18n;
