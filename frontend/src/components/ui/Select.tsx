import { useTranslation } from 'react-i18next';
import { useCompactFields } from './fieldSize';
import {
  Button,
  FieldError,
  Label,
  ListBox,
  ListBoxItem,
  Popover,
  Select as AriaSelect,
  SelectValue,
} from 'react-aria-components';
import { errorClass, fieldGroup, inputClass, labelClass } from './fieldStyles';

export interface SelectOption {
  value: string;
  label: string;
}

export interface SelectProps {
  id: string;
  label: string;
  placeholder: string;
  options: SelectOption[];
  value: string | null;
  onChange: (value: string) => void;
  error?: string;
}

export function Select({ id, label, placeholder, options, value, onChange, error }: SelectProps) {
  const { t } = useTranslation();
  const compact = useCompactFields();
  const invalid = Boolean(error);
  return (
    <div id={`${id}-field`} className={compact ? 'mb-4' : fieldGroup(invalid)}>
      <AriaSelect
        selectedKey={value}
        onSelectionChange={(key) => key !== null && onChange(String(key))}
        isInvalid={invalid}
        placeholder={placeholder}
      >
        <Label className={compact ? 'block text-sm font-semibold' : labelClass}>{label}</Label>
        <Button
          className={`${inputClass(invalid)} data-[pressed]:border-focus-ring flex items-center justify-between gap-2 text-left sm:max-w-sm ${compact ? '!mt-1 !min-h-9 !px-2 !py-1.5 !text-sm' : ''}`}
        >
          <SelectValue className="data-[placeholder]:text-ink-muted truncate" />
          <svg
            aria-hidden
            viewBox="0 0 16 16"
            className="text-ink-muted size-4 shrink-0"
            fill="currentColor"
          >
            <path d="M2 5h12L8 12z" />
          </svg>
        </Button>
        <FieldError className={errorClass}>
          <span className="sr-only">{t('common.errorPrefix')}</span>
          <span className={compact ? 'text-error mt-1 block text-sm font-semibold' : undefined}>
            {error}
          </span>
        </FieldError>
        <Popover className="border-line bg-surface w-(--trigger-width) rounded-[var(--radius-control)] border py-1 shadow-[0_8px_24px_rgba(25,33,43,0.16)]">
          <ListBox className={`max-h-80 overflow-auto outline-none ${compact ? 'text-sm' : ''}`}>
            {options.map((option) => (
              <ListBoxItem
                key={option.value}
                id={option.value}
                textValue={option.label}
                className={`data-[focused]:bg-ghost-hover data-[selected]:text-brand cursor-default px-3 outline-none data-[selected]:font-semibold ${compact ? 'py-1.5 text-sm' : 'py-2'}`}
              >
                {option.label}
              </ListBoxItem>
            ))}
          </ListBox>
        </Popover>
      </AriaSelect>
    </div>
  );
}
