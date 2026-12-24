import { type RefObject, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import {
  FieldError,
  Input,
  Label,
  Text,
  TextArea,
  TextField as AriaTextField,
} from 'react-aria-components';
import { smallTextClass, useCompactFields } from './fieldSize';
import { GeezToggle, useGeezTyping } from './GeezTyping';
import { errorClass, fieldGroup, hintClass, inputClass, labelClass } from './fieldStyles';

export interface TextFieldProps {
  /** The error summary links to `${id}-field` and focuses the input inside it. */
  id: string;
  label: string;
  value: string;
  onChange: (value: string) => void;
  hint?: string;
  error?: string;
  optional?: boolean;
  multiline?: boolean;
  rows?: number;
  /** Shows a live character count for long answers. */
  maxLength?: number;
  type?: 'text' | 'email' | 'tel' | 'password' | 'date';
  inputMode?: 'text' | 'email' | 'tel' | 'numeric' | 'decimal';
  autoComplete?: string;
  spellCheck?: boolean;
  /** Narrower input for short answers like codes and phone numbers. */
  width?: 'full' | 'medium' | 'short';
  className?: string;
  /** Free text a person writes in their own language: offers Ge'ez typing in Amharic and Tigrinya. */
  geez?: boolean;
}

const widths = { full: '', medium: 'sm:max-w-sm', short: 'sm:max-w-56' };

export function TextField({
  id,
  label,
  value,
  onChange,
  hint,
  error,
  optional,
  multiline,
  rows = 6,
  maxLength,
  type = 'text',
  inputMode,
  autoComplete,
  spellCheck,
  width = 'full',
  className = '',
  geez = false,
}: TextFieldProps) {
  const { t } = useTranslation();
  const compact = useCompactFields();
  const invalid = Boolean(error);
  const remaining = maxLength === undefined ? undefined : maxLength - value.length;
  const fieldRef = useRef<HTMLInputElement | HTMLTextAreaElement>(null);
  const typing = useGeezTyping(fieldRef, geez);
  const label_ = (
    <Label className={compact ? 'block text-sm font-semibold' : labelClass}>
      {label} {optional && <span className="font-normal">{t('common.optional')}</span>}
    </Label>
  );

  return (
    <div id={`${id}-field`} className={`${compact ? 'mb-4' : fieldGroup(invalid)} ${className}`}>
      <AriaTextField
        value={value}
        onChange={onChange}
        isInvalid={invalid}
        type={type}
        inputMode={inputMode}
        autoComplete={autoComplete}
      >
        {typing.available ? (
          <div className="flex items-end justify-between gap-3">
            {label_}
            <GeezToggle active={typing.active} onToggle={typing.toggle} />
          </div>
        ) : (
          label_
        )}
        {hint && (
          <Text
            slot="description"
            className={compact ? `text-ink-muted mt-1 block ${smallTextClass(true)}` : hintClass}
          >
            {hint}
          </Text>
        )}
        <FieldError className={errorClass}>
          <span className="sr-only">{t('common.errorPrefix')}</span>
          <span className={compact ? 'mt-1 block text-sm font-semibold text-error' : undefined}>
            {error}
          </span>
        </FieldError>
        {multiline ? (
          <TextArea
            ref={fieldRef as RefObject<HTMLTextAreaElement>}
            rows={rows}
            spellCheck={spellCheck}
            className={`${inputClass(invalid)} resize-y ${compact ? '!mt-1 !min-h-9 !px-2 !py-1.5 !text-sm' : ''}`}
          />
        ) : (
          <Input
            ref={fieldRef as RefObject<HTMLInputElement>}
            spellCheck={spellCheck}
            className={`${inputClass(invalid)} ${widths[width]} ${compact ? '!mt-1 !min-h-9 !px-2 !py-1.5 !text-sm' : ''}`}
          />
        )}
        {remaining !== undefined && (
          <p
            aria-live="polite"
            className={`mt-1 ${smallTextClass(compact)} ${remaining < 0 ? 'text-error font-bold' : 'text-ink-muted'}`}
          >
            {remaining >= 0
              ? t('submit.charactersLeft', { count: remaining })
              : t('submit.charactersTooMany', { count: -remaining })}
          </p>
        )}
      </AriaTextField>
    </div>
  );
}
