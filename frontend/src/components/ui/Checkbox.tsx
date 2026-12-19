import { useTranslation } from 'react-i18next';
import { Checkbox as AriaCheckbox } from 'react-aria-components';
import { errorClass, fieldGroup } from './fieldStyles';

export interface CheckboxProps {
  id: string;
  label: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
  error?: string;
}

export function Checkbox({ id, label, checked, onChange, error }: CheckboxProps) {
  const { t } = useTranslation();
  const invalid = Boolean(error);
  return (
    <div id={`${id}-field`} className={fieldGroup(invalid)}>
      {error && (
        <p className={`${errorClass} mb-2`}>
          <span className="sr-only">{t('common.errorPrefix')}</span>
          {error}
        </p>
      )}
      <AriaCheckbox
        isSelected={checked}
        onChange={onChange}
        isInvalid={invalid}
        className="flex cursor-default items-start gap-3 outline-none"
      >
        {({ isSelected, isFocusVisible }) => (
          <>
            <span
              aria-hidden
              className={
                'bg-surface flex size-8 shrink-0 items-center justify-center border-2 ' +
                (invalid ? 'border-error ' : 'border-ink ') +
                (isFocusVisible ? 'ring-focus ring-4' : '')
              }
            >
              {isSelected && (
                <svg
                  viewBox="0 0 24 24"
                  className="size-6"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="3.5"
                >
                  <path d="M4 12.5l5 5L20 6.5" strokeLinecap="square" />
                </svg>
              )}
            </span>
            <span className="pt-1">{label}</span>
          </>
        )}
      </AriaCheckbox>
    </div>
  );
}
