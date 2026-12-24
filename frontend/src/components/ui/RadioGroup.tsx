import { useTranslation } from 'react-i18next';
import { useId, type ReactNode } from 'react';
import {
  FieldError,
  Label,
  Radio,
  RadioGroup as AriaRadioGroup,
  Text,
} from 'react-aria-components';
import { errorClass, fieldGroup, hintClass, legendClass, choiceBoxClass } from './fieldStyles';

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
  /** Each option in its own bordered box, side by side on wider screens. */
  tiles?: boolean;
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
  tiles = false,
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
        <div className={tiles ? 'mt-3 grid gap-3 sm:grid-cols-2' : 'mt-3 flex flex-col gap-2.5'}>
          {options.map((option) => (
            <Radio
              key={option.value}
              value={option.value}
              // The hint describes the option; it is not part of its name.
              aria-describedby={option.hint ? `${baseId}-${option.value}-hint` : undefined}
              className={({ isSelected }) =>
                tiles
                  ? `group flex cursor-default items-start gap-3 rounded-[var(--radius-card)] border p-4 transition-colors outline-none ${
                      isSelected
                        ? 'border-brand bg-brand/5 shadow-[inset_0_0_0_1px_var(--color-brand)]'
                        : 'border-line bg-surface hover:border-field-hover'
                    }`
                  : 'group flex cursor-default items-start gap-3 py-1 outline-none'
              }
            >
              {({ isSelected, isFocusVisible, isHovered }) => (
                <>
                  <span
                    aria-hidden
                    className={choiceBoxClass({
                      invalid,
                      isSelected,
                      isFocusVisible,
                      isHovered,
                      round: true,
                    })}
                  >
                    {isSelected && <span className="bg-brand size-3.5 rounded-full" />}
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
        <FieldError className={errorClass}>
          <span className="sr-only">{t('common.errorPrefix')}</span>
          {error}
        </FieldError>
      </AriaRadioGroup>
      {/* Outside the radio group, so arrow keys in a follow-up text box stay in the text box. */}
      {revealed && <div className="border-line mt-4 ml-3.5 border-l-2 pt-1 pl-7">{revealed}</div>}
    </div>
  );
}
