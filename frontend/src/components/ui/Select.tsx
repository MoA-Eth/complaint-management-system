import { useTranslation } from 'react-i18next';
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
  const invalid = Boolean(error);
  return (
    <div id={`${id}-field`} className={fieldGroup(invalid)}>
      <AriaSelect
        selectedKey={value}
        onSelectionChange={(key) => key !== null && onChange(String(key))}
        isInvalid={invalid}
        placeholder={placeholder}
      >
        <Label className={labelClass}>{label}</Label>
        <FieldError className={errorClass}>
          <span className="sr-only">{t('common.errorPrefix')}</span>
          {error}
        </FieldError>
        <Button
          className={`${inputClass(invalid)} data-[focus-visible]:outline-focus flex items-center justify-between gap-2 text-left data-[focus-visible]:shadow-[inset_0_0_0_2px_var(--color-ink)] data-[focus-visible]:outline-3 sm:max-w-sm`}
        >
          <SelectValue className="data-[placeholder]:text-ink-muted truncate" />
          <svg aria-hidden viewBox="0 0 16 16" className="size-4 shrink-0" fill="currentColor">
            <path d="M2 5h12L8 12z" />
          </svg>
        </Button>
        <Popover className="border-ink bg-surface w-(--trigger-width) border-2 shadow-[0_4px_0_rgba(0,0,0,0.15)]">
          <ListBox className="max-h-80 overflow-auto outline-none">
            {options.map((option) => (
              <ListBoxItem
                key={option.value}
                id={option.value}
                textValue={option.label}
                className="data-[focused]:bg-link cursor-default px-3 py-2 outline-none data-[focused]:text-white data-[selected]:font-bold"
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
