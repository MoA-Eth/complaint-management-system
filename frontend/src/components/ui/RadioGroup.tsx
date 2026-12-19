import { useTranslation } from 'react-i18next';
import { useId, type ReactNode } from 'react';
import {
  FieldError,
  Label,
  Radio,
  RadioGroup as AriaRadioGroup,
  Text,
} from 'react-aria-components';
import { errorClass, fieldGroup, hintClass, legendClass } from './fieldStyles';

export interface RadioOption {
  value: string;
  label: string;
  hint?: string;
  /** Follow-up questions shown below the group while this option is selected. */
  reveal?: ReactNode;
}

export interface RadioGroupProps {
  id: string;
  label: string;
  options: RadioOption[];
  value: string | null;
  onChange: (value: string) => void;
  hint?: string;
  error?: string;
  /** Smaller label when the group sits inside a larger section. */
  labelSize?: 'large' | 'normal';
}

export function RadioGroup({
  id,
  label,
  options,
  value,
  onChange,
  hint,
  error,
  labelSize = 'large',
}: RadioGroupProps) {
  const { t } = useTranslation();
  const invalid = Boolean(error);
  const baseId = useId();
  const revealed = options.find((option) => option.value === value)?.reveal;
  return (
    <div id={`${id}-field`} className={fieldGroup(invalid)}>
      <AriaRadioGroup value={value} onChange={onChange} isInvalid={invalid}>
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
            <Radio
              key={option.value}
              value={option.value}
              // The hint describes the option; it is not part of its name.
              aria-describedby={option.hint ? `${baseId}-${option.value}-hint` : undefined}
              className="group flex cursor-default items-start gap-3 py-1 outline-none"
            >
              {({ isSelected, isFocusVisible }) => (
                <>
                  <span
                    aria-hidden
                    className={
                      'bg-surface mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-full border-2 ' +
                      (invalid ? 'border-error ' : 'border-ink ') +
                      (isFocusVisible ? 'ring-focus ring-4' : '')
                    }
                  >
                    {isSelected && <span className="bg-ink size-4 rounded-full" />}
                  </span>
                  <span className="pt-1">
                    <span className="block">{option.label}</span>
                    {option.hint && (
                      <span
                        id={`${baseId}-${option.value}-hint`}
                        aria-hidden
                        className="text-ink-muted block"
                      >
                        {option.hint}
                      </span>
                    )}
                  </span>
                </>
              )}
            </Radio>
          ))}
        </div>
      </AriaRadioGroup>
      {/* Outside the radio group, so arrow keys in a follow-up text box stay in the text box. */}
      {revealed && <div className="border-rule mt-4 ml-4 border-l-4 pt-1 pl-7">{revealed}</div>}
    </div>
  );
}
