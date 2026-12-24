import { useTranslation } from 'react-i18next';
import type { ReactNode } from 'react';
import {
  Checkbox,
  CheckboxGroup as AriaCheckboxGroup,
  FieldError,
  Label,
  Text,
} from 'react-aria-components';
import { errorClass, fieldGroup, hintClass, legendClass, choiceBoxClass } from './fieldStyles';
import { useCompactFields } from './fieldSize';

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
  const compact = useCompactFields();
  const invalid = Boolean(error);
  const revealed = options.filter((option) => option.reveal && value.includes(option.value));
  return (
    <div id={`${id}-field`} className={compact ? 'mb-4' : fieldGroup(invalid)}>
      <AriaCheckboxGroup value={value} onChange={onChange} isInvalid={invalid}>
        <Label
          className={
            compact
              ? 'mb-1 block text-sm font-semibold'
              : labelSize === 'large'
                ? legendClass
                : 'mb-1 block text-base font-semibold sm:text-lg'
          }
        >
          {label}
        </Label>
        {hint && (
          <Text
            slot="description"
            className={compact ? 'text-ink-muted mt-1 block text-sm' : hintClass}
          >
            {hint}
          </Text>
        )}
        <div className={`mt-2 flex flex-col ${compact ? 'gap-1.5' : 'gap-2.5'}`}>
          {options.map((option) => (
            <Checkbox
              key={option.value}
              value={option.value}
              className="flex cursor-default items-start gap-3 py-1 outline-none"
            >
              {({ isSelected, isFocusVisible, isHovered }) => (
                <>
                  <span
                    aria-hidden
                    className={`${choiceBoxClass({ invalid, isSelected, isFocusVisible, isHovered })} ${compact ? 'size-5' : ''}`}
                  >
                    {isSelected && (
                      <svg
                        viewBox="0 0 24 24"
                        className={compact ? 'size-4' : 'size-5'}
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="3.5"
                      >
                        <path d="M4 12.5l5 5L20 6.5" strokeLinecap="round" />
                      </svg>
                    )}
                  </span>
                  <span className={`pt-1 ${compact ? 'text-sm' : ''}`}>{option.label}</span>
                </>
              )}
            </Checkbox>
          ))}
        </div>
        <FieldError className={errorClass}>
          <span className="sr-only">{t('common.errorPrefix')}</span>
          <span className={compact ? 'text-error mt-1 block text-sm font-semibold' : undefined}>
            {error}
          </span>
        </FieldError>
      </AriaCheckboxGroup>
      {revealed.map((option) => (
        <div key={option.value} className="border-line mt-4 ml-3.5 border-l-2 pt-1 pl-7">
          {option.reveal}
        </div>
      ))}
    </div>
  );
}
