import { Button, Menu, MenuItem, MenuTrigger, Popover } from 'react-aria-components';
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
 * A small menu showing the language in use; it lists "English" and "አማርኛ", each written in its
 * own language, so people find theirs whatever language the page is in.
 */
export function LanguageSwitcher() {
  const { t, i18n } = useTranslation();
  const current = LANGUAGES.find((language) => language === i18n.language) ?? 'en';
  return (
    <MenuTrigger>
      <Button
        aria-label={`${t('language.label')}: ${t(`language.${current}`)}`}
        className={`${headerControlClass} data-[focus-visible]:!bg-focus data-[focus-visible]:!text-ink outline-none`}
      >
        <Icon name="globe" className="size-5" />
        <span lang={current}>{t(`language.${current}`)}</span>
        <Icon name="chevronDown" className="size-4" />
      </Button>
      <Popover
        placement="bottom end"
        offset={4}
        className="border-line bg-surface min-w-36 rounded-[var(--radius-card)] border py-1 shadow-[0_12px_32px_rgba(25,33,43,0.18)]"
      >
        <Menu
          aria-label={t('language.label')}
          selectionMode="single"
          selectedKeys={[current]}
          onAction={(key) => {
            const chosen = LANGUAGES.find((language) => language === key);
            if (chosen) chooseLanguage(chosen);
          }}
          className="outline-none"
        >
          {LANGUAGES.map((language) => (
            <MenuItem
              key={language}
              id={language}
              lang={language}
              textValue={t(`language.${language}`)}
              className="text-ink data-[selected]:text-brand-darker flex cursor-pointer items-center justify-between gap-3 px-3 py-2 font-semibold outline-none data-[focused]:bg-[#e6f2ea]"
            >
              {({ isSelected }) => (
                <>
                  {t(`language.${language}`)}
                  {isSelected && <Icon name="check" className="text-brand size-4" />}
                </>
              )}
            </MenuItem>
          ))}
        </Menu>
      </Popover>
    </MenuTrigger>
  );
}
