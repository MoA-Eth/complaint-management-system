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
import { fieldStates } from '@/components/ui/fieldStyles';
import { Hint } from '@/components/ui/Hint';
import { useCompactFields } from '@/components/ui/fieldSize';
import { Icon, type IconName } from './Icon';

/**
 * Compact controls for the staff workspace, where people scan and filter many records a day.
 * Same states as the public fields (slate edge, navy on hover, 2px blue edge when focused), in a
 * denser size. Labels are small and slate, like a form's column headings.
 */
const control =
  `block h-10 w-full px-3 text-base ${fieldStates(false)} hover:border-field-hover ` +
  'focus:border-focus-ring focus:shadow-[inset_0_0_0_1px_var(--color-focus-ring)]';

export const compactLabel = 'mb-1 block text-xs font-semibold text-ink-muted';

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
          className="text-ink-muted pointer-events-none absolute top-2.5 left-3 size-5"
        />
        <Input
          placeholder={placeholder}
          className={`${control} pl-10 [&::-webkit-search-cancel-button]:hidden`}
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
        className={`${control} data-[pressed]:border-focus-ring flex items-center justify-between gap-2 text-left`}
      >
        <SelectValue className="truncate" />
        <svg
          aria-hidden
          viewBox="0 0 16 16"
          className="text-ink-muted size-3.5 shrink-0"
          fill="currentColor"
        >
          <path d="M2 5h12L8 12z" />
        </svg>
      </AriaButton>
      <Popover className="border-line bg-surface min-w-(--trigger-width) rounded-[var(--radius-control)] border py-1 shadow-[0_8px_24px_rgba(25,33,43,0.16)]">
        <ListBox className="max-h-80 overflow-auto outline-none">
          {items.map((item) => (
            <ListBoxItem
              key={item.value || '__all'}
              id={item.value || '__all'}
              textValue={item.label}
              className="data-[focused]:bg-ghost-hover data-[selected]:text-brand cursor-default px-3 py-2 text-base outline-none data-[selected]:font-semibold"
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

const focusRing =
  'outline-none data-[focus-visible]:outline-2 data-[focus-visible]:outline-offset-2 ' +
  'data-[focus-visible]:outline-focus-ring';

const smallBase =
  'inline-flex h-10 items-center justify-center gap-2 rounded-[var(--radius-control)] border px-4 ' +
  'text-base font-semibold whitespace-nowrap cursor-default select-none transition-colors ' +
  `data-[disabled]:opacity-50 ${focusRing}`;

/**
 * primary: solid blue, the page's main action. secondary: white with blue text, edge turns blue
 * on hover. neutral: white with slate text, darkens when pressed. danger: solid red. quiet: a
 * link-like text button.
 */
const smallVariants = {
  primary:
    'border-brand bg-brand text-white data-[hovered]:border-brand-dark data-[hovered]:bg-brand-dark data-[pressed]:border-brand-darker data-[pressed]:bg-brand-darker',
  secondary:
    'border-line bg-surface text-brand data-[hovered]:border-brand data-[pressed]:bg-ghost-active',
  neutral:
    'border-line bg-surface text-ink-muted data-[hovered]:border-ink-muted data-[pressed]:border-ink data-[pressed]:bg-ink data-[pressed]:text-white',
  danger:
    'border-error bg-error text-white data-[hovered]:border-[#a0201a] data-[hovered]:bg-[#a0201a] data-[pressed]:bg-[#7d1912]',
  quiet:
    'border-transparent px-1 text-link data-[hovered]:text-link-hover data-[hovered]:underline',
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
  const compact = useCompactFields();
  return (
    <AriaButton
      {...props}
      className={`${smallBase} ${smallVariants[variant]} ${compact ? '!h-9 !px-3 !text-sm' : ''} ${className}`}
    >
      {icon && <Icon name={icon} className="size-4" />}
      {children}
    </AriaButton>
  );
}

/**
 * A square button with just an icon, e.g. close (✕) or a menu (⋮): no edge, a light grey square
 * on hover and when pressed. `label` is its accessible name and tooltip.
 */
export function IconButton({
  icon,
  label,
  className = '',
  ...props
}: Omit<AriaButtonProps, 'className' | 'children' | 'aria-label'> & {
  icon: IconName;
  label: string;
  className?: string;
}) {
  // The label is also shown on hover, so the icon's meaning is never a guess.
  return (
    <Hint text={label} focusable>
      <AriaButton
        {...props}
        aria-label={label}
        className={
          'text-ink inline-flex size-10 shrink-0 cursor-default items-center justify-center rounded-[var(--radius-control)] ' +
          'data-[hovered]:bg-ghost-hover data-[pressed]:bg-ghost-active transition-colors data-[disabled]:opacity-50 ' +
          `${focusRing} ${className}`
        }
      >
        <Icon name={icon} className="size-5" />
      </AriaButton>
    </Hint>
  );
}

/** Title row of a staff page, with optional actions on the right. */
export function PageHeader({
  eyebrow,
  title,
  description,
  actions,
}: {
  /** The section the page belongs to, e.g. "Operations", shown small above the title. */
  eyebrow?: string;
  title: string;
  description?: ReactNode;
  actions?: ReactNode;
}) {
  return (
    <div className="mb-4 flex flex-wrap items-end justify-between gap-3 sm:mb-6 sm:gap-4">
      <div className="min-w-0">
        {eyebrow && (
          <p className="text-brand hidden text-xs font-bold tracking-[0.12em] uppercase sm:block">
            {eyebrow}
          </p>
        )}
        <h1 className="text-2xl leading-tight font-bold sm:mt-1 sm:text-3xl">{title}</h1>
        {description && (
          <p className="text-ink-muted mt-1 max-w-3xl text-sm sm:text-base">{description}</p>
        )}
      </div>
      {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
    </div>
  );
}

/** The white card a list sits in: its views, search and filters, table and page buttons. */
export function Panel({ label, children }: { label?: string; children: ReactNode }) {
  return (
    <section
      aria-label={label}
      className="bg-surface border-line-soft mb-6 rounded-[var(--radius-card)] border p-3 sm:p-5"
    >
      {children}
    </section>
  );
}

/** A small tag, e.g. "Sensitive" or "Inactive"; `hint` explains it on hover or focus. */
export function Tag({
  tone = 'neutral',
  children,
  hint,
}: {
  tone?: 'neutral' | 'warning' | 'danger' | 'success' | 'info';
  children: ReactNode;
  hint?: ReactNode;
}) {
  const tones = {
    neutral: 'bg-surface-muted text-ink',
    warning: 'bg-[#fff7bf] text-[#594d00]',
    danger: 'bg-[#f4cdc6] text-[#2a0b06]',
    success: 'bg-[#cce2d8] text-[#005a30]',
    info: 'bg-[#d2e2f1] text-[#0c2d4a]',
  };
  const tag = (
    <span
      className={`inline-block rounded-full px-2.5 py-0.5 text-sm font-semibold whitespace-nowrap ${tones[tone]}`}
    >
      {children}
    </span>
  );
  return hint ? <Hint text={hint}>{tag}</Hint> : tag;
}

/**
 * Tables: a grey-blue header row in small slate text, thin dividers, a faint highlight on hover
 * (rows add `rowClass`).
 */
export const tableClass = 'w-full border-collapse text-left text-base';
export const thClass =
  'bg-table-head border-b border-line-soft h-10 px-3 py-2 text-sm font-medium text-ink-muted whitespace-nowrap align-middle';
export const tdClass = 'border-b border-line-soft px-3 py-3 align-top';
export const rowClass = 'transition-colors hover:bg-row-hover';
