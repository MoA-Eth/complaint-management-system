import { useTranslation } from 'react-i18next';
import type { ReactNode } from 'react';
import {
  Checkbox,
  CheckboxGroup as AriaCheckboxGroup,
  FieldError,
  Label,
  Text,
} from 'react-aria-components';
import { errorClass, fieldGroup, hintClass, legendClass } from './fieldStyles';

export interface CheckboxOption {
  value: string;
  label: string;
  /** Follow-up question shown below the group while this option is ticked. */
  reveal?: ReactNode;
}

export interface CheckboxGroupProps {
  id: string;
  label: string;
  options: CheckboxOption[];
  value: string[];
  onChange: (value: string[]) => void;
  hint?: string;
  error?: string;
  labelSize?: 'large' | 'normal';
}

/** "Select all that apply": a labelled group of checkboxes. */
export function CheckboxGroup({
  id,
  label,
  options,
  value,
  onChange,
  hint,
  error,
  labelSize = 'large',
}: CheckboxGroupProps) {
  const { t } = useTranslation();
  const invalid = Boolean(error);
  const revealed = options.filter((option) => option.reveal && value.includes(option.value));
  return (
    <div id={`${id}-field`} className={fieldGroup(invalid)}>
      <AriaCheckboxGroup value={value} onChange={onChange} isInvalid={invalid}>
        <Label
          className={
            labelSize === 'large' ? legendClass : 'mb-1 block text-base font-semibold sm:text-lg'
          }
        >
          {label}
        </Label>
        {hint && (
          <Text slot="description" className={hintClass}>
            {hint}
          </Text>
        )}
        <FieldError className={errorClass}>
          <span className="sr-only">{t('common.errorPrefix')}</span>
          {error}
        </FieldError>
        <div className="mt-3 flex flex-col gap-2.5">
          {options.map((option) => (
            <Checkbox
              key={option.value}
              value={option.value}
              className="flex cursor-default items-start gap-3 py-1 outline-none"
            >
              {({ isSelected, isFocusVisible }) => (
                <>
                  <span
                    aria-hidden
                    className={
                      'bg-surface mt-0.5 flex size-8 shrink-0 items-center justify-center border-2 ' +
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
                  <span className="pt-1">{option.label}</span>
                </>
              )}
            </Checkbox>
          ))}
        </div>
      </AriaCheckboxGroup>
      {revealed.map((option) => (
        <div key={option.value} className="border-rule mt-4 ml-4 border-l-4 pt-1 pl-7">
          {option.reveal}
        </div>
      ))}
    </div>
  );
}
