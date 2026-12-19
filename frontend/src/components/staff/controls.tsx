import type { ReactNode } from 'react';
import {
  Button as AriaButton,
  Input,
  Label,
  ListBox,
  ListBoxItem,
  Popover,
  SearchField,
  Select,
  SelectValue,
  type ButtonProps as AriaButtonProps,
} from 'react-aria-components';
import { Icon, type IconName } from './Icon';

/**
 * Compact controls for the staff workspace, where people scan and filter many records a day.
 * Same visual language as the public forms (square, thick borders, yellow focus), smaller.
 */
const control =
  'block h-10 w-full border-2 border-rule-strong bg-surface px-2 text-base text-ink outline-none ' +
  'data-[focused]:outline-3 data-[focused]:outline-focus data-[focused]:shadow-[inset_0_0_0_2px_var(--color-ink)] ' +
  'focus-visible:outline-3 focus-visible:outline-focus';

export const compactLabel = 'mb-1 block text-sm font-semibold';

export function SearchInput({
  label,
  value,
  onChange,
  onSubmit,
  placeholder,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  onSubmit?: (value: string) => void;
  placeholder?: string;
}) {
  return (
    <SearchField value={value} onChange={onChange} onSubmit={onSubmit} className="min-w-0">
      <Label className={compactLabel}>{label}</Label>
      <div className="relative">
        <Icon
          name="search"
          className="text-ink-muted pointer-events-none absolute top-2.5 left-2 size-5"
        />
        <Input
          placeholder={placeholder}
          className={`${control} pl-9 [&::-webkit-search-cancel-button]:hidden`}
        />
      </div>
    </SearchField>
  );
}

export interface Option {
  value: string;
  label: string;
}

/** A filter dropdown. The empty value "" is the "All" option. */
export function FilterSelect({
  label,
  value,
  options,
  onChange,
  allLabel,
}: {
  label: string;
  value: string;
  options: Option[];
  onChange: (value: string) => void;
  allLabel: string;
}) {
  const items = [{ value: '', label: allLabel }, ...options];
  return (
    <Select
      selectedKey={value || '__all'}
      onSelectionChange={(key) => onChange(key === '__all' || key === null ? '' : String(key))}
      className="min-w-0"
    >
      <Label className={compactLabel}>{label}</Label>
      <AriaButton
        className={`${control} data-[focus-visible]:outline-focus flex items-center justify-between gap-2 text-left data-[focus-visible]:outline-3`}
      >
        <SelectValue className="truncate" />
        <svg aria-hidden viewBox="0 0 16 16" className="size-3.5 shrink-0" fill="currentColor">
          <path d="M2 5h12L8 12z" />
        </svg>
      </AriaButton>
      <Popover className="border-ink bg-surface min-w-(--trigger-width) border-2 shadow-[0_4px_0_rgba(0,0,0,0.15)]">
        <ListBox className="max-h-80 overflow-auto outline-none">
          {items.map((item) => (
            <ListBoxItem
              key={item.value || '__all'}
              id={item.value || '__all'}
              textValue={item.label}
              className="data-[focused]:bg-link cursor-default px-3 py-1.5 text-base outline-none data-[focused]:text-white data-[selected]:font-bold"
            >
              {item.label}
            </ListBoxItem>
          ))}
        </ListBox>
      </Popover>
    </Select>
  );
}

/** Plain date input; the browser's own picker is the most familiar one for staff. */
export function DateInput({
  id,
  label,
  value,
  onChange,
}: {
  id: string;
  label: string;
  value: string;
  onChange: (value: string) => void;
}) {
  return (
    <div className="min-w-0">
      <label htmlFor={id} className={compactLabel}>
        {label}
      </label>
      <input
        id={id}
        type="date"
        value={value}
        onChange={(event) => onChange(event.target.value)}
        className={control}
      />
    </div>
  );
}

const smallBase =
  'inline-flex h-10 items-center justify-center gap-2 px-3 text-base font-semibold cursor-default select-none ' +
  'outline-none data-[disabled]:opacity-50 data-[focus-visible]:bg-focus data-[focus-visible]:text-ink ' +
  'data-[focus-visible]:shadow-[0_2px_0_var(--color-ink)]';

const smallVariants = {
  primary:
    'bg-brand text-white shadow-[0_2px_0_var(--color-brand-darker)] data-[hovered]:bg-brand-dark data-[pressed]:translate-y-0.5 data-[pressed]:shadow-none',
  secondary:
    'bg-surface-muted text-ink shadow-[0_2px_0_#858686] data-[hovered]:bg-[#dbdad9] data-[pressed]:translate-y-0.5 data-[pressed]:shadow-none',
  danger:
    'bg-error text-white shadow-[0_2px_0_#55150e] data-[hovered]:bg-[#a0201a] data-[pressed]:translate-y-0.5 data-[pressed]:shadow-none',
  quiet: 'text-link underline underline-offset-2 data-[hovered]:text-link-hover px-1',
} as const;

export function SmallButton({
  variant = 'secondary',
  icon,
  children,
  className = '',
  ...props
}: Omit<AriaButtonProps, 'className' | 'children'> & {
  variant?: keyof typeof smallVariants;
  icon?: IconName;
  children: ReactNode;
  className?: string;
}) {
  return (
    <AriaButton {...props} className={`${smallBase} ${smallVariants[variant]} ${className}`}>
      {icon && <Icon name={icon} className="size-4" />}
      {children}
    </AriaButton>
  );
}

/** Title row of a staff page, with optional actions on the right. */
export function PageHeader({
  title,
  description,
  actions,
}: {
  title: string;
  description?: string;
  actions?: ReactNode;
}) {
  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
      <div className="min-w-0">
        <h1 className="text-2xl leading-tight font-bold sm:text-3xl">{title}</h1>
        {description && <p className="text-ink-muted mt-1 text-base">{description}</p>}
      </div>
      {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
    </div>
  );
}

/** A small uppercase tag, e.g. "Sensitive" or "Inactive". */
export function Tag({
  tone = 'neutral',
  children,
}: {
  tone?: 'neutral' | 'warning' | 'danger' | 'success' | 'info';
  children: ReactNode;
}) {
  const tones = {
    neutral: 'bg-surface-muted text-ink',
    warning: 'bg-[#fff7bf] text-[#594d00]',
    danger: 'bg-[#f4cdc6] text-[#2a0b06]',
    success: 'bg-[#cce2d8] text-[#005a30]',
    info: 'bg-[#d2e2f1] text-[#0c2d4a]',
  };
  return (
    <span
      className={`inline-block px-1.5 py-0.5 text-xs font-bold tracking-wide whitespace-nowrap uppercase ${tones[tone]}`}
    >
      {children}
    </span>
  );
}

export const tableClass = 'w-full border-collapse text-left text-base';
export const thClass =
  'border-b-2 border-ink px-3 py-2 text-sm font-semibold whitespace-nowrap align-bottom';
export const tdClass = 'border-b border-rule px-3 py-2.5 align-top';
