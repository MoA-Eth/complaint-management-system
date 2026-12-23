import { useTranslation } from 'react-i18next';
import type { LocalizedName } from '@/api/complaints';
import { TextField } from '@/components/ui/TextField';

/** The federal languages besides English and Amharic, whose names are optional. */
export const OTHER_LANGUAGES = ['om', 'ti', 'so', 'aa'] as const;
export type OtherLanguage = (typeof OTHER_LANGUAGES)[number];
export type OtherNames = Record<OtherLanguage, string>;

/** The form's starting values from a saved name. */
export function otherNames(name?: LocalizedName): OtherNames {
  return {
    om: name?.om ?? '',
    ti: name?.ti ?? '',
    so: name?.so ?? '',
    aa: name?.aa ?? '',
  };
}

/** What the API takes: trimmed names; empty ones are dropped and shown in English. */
export function namesForApi(names: OtherNames): Partial<Record<OtherLanguage, string>> {
  return Object.fromEntries(
    OTHER_LANGUAGES.map((language) => [language, names[language].trim()]).filter(
      ([, text]) => text,
    ),
  );
}

/** Optional names in Afaan Oromo, Tigrinya, Somali and Afar, shown on the public pages. */
export function OtherLanguageNames({
  idPrefix,
  value,
  onChange,
}: {
  idPrefix: string;
  value: OtherNames;
  onChange: (value: OtherNames) => void;
}) {
  const { t } = useTranslation();
  return (
    <fieldset className="border-line mb-6 rounded-[var(--radius-control)] border px-4 pt-3">
      <legend className="px-1 font-semibold">{t('otherLanguages.title')}</legend>
      <p className="text-ink-muted mb-4 text-sm">{t('otherLanguages.hint')}</p>
      {OTHER_LANGUAGES.map((language) => (
        <TextField
          key={language}
          id={`${idPrefix}-name-${language}`}
          label={t(`language.${language}`)}
          optional
          value={value[language]}
          onChange={(text) => onChange({ ...value, [language]: text })}
        />
      ))}
    </fieldset>
  );
}
