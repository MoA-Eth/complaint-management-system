import { createInstance } from 'i18next';
import { initReactI18next } from 'react-i18next';
import en from './locales/en.json';

/**
 * Every user-facing string goes through i18n so Amharic (and other languages) can be added as
 * another file in ./locales without touching components.
 */
export const resources = { en: { translation: en } } as const;

const i18n = createInstance();
void i18n.use(initReactI18next).init({
  resources,
  lng: 'en',
  fallbackLng: 'en',
  interpolation: { escapeValue: false }, // React already escapes output.
});

export default i18n;
