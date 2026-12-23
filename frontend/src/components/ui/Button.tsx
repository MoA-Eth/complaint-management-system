import { Button as AriaButton, type ButtonProps as AriaButtonProps } from 'react-aria-components';
import { useCompactFields } from './fieldSize';

type Variant = 'primary' | 'secondary';

/**
 * Flat buttons with slightly rounded corners. Primary is solid brand colour (green on the public
 * pages, blue in the staff workspace); secondary is white with brand-coloured text and a light
 * edge that takes the brand colour on hover. Keyboard focus shows a blue ring.
 */
const base =
  'relative inline-flex min-h-11 items-center justify-center rounded-[var(--radius-control)] ' +
  'border px-5 py-2 text-base font-semibold cursor-default select-none transition-colors sm:text-lg ' +
  'outline-none data-[focus-visible]:outline-2 data-[focus-visible]:outline-offset-2 ' +
  'data-[focus-visible]:outline-focus-ring data-[disabled]:opacity-60';

const variants: Record<Variant, string> = {
  primary:
    'border-brand bg-brand text-white data-[hovered]:border-brand-dark data-[hovered]:bg-brand-dark ' +
    'data-[pressed]:border-brand-darker data-[pressed]:bg-brand-darker',
  secondary:
    'border-line bg-surface text-brand data-[hovered]:border-brand ' +
    'data-[pressed]:bg-ghost-active data-[pressed]:border-brand',
};

export interface ButtonProps extends Omit<AriaButtonProps, 'className'> {
  variant?: Variant;
  className?: string;
}

export function Button({ variant = 'primary', className = '', ...props }: ButtonProps) {
  const compact = useCompactFields();
  return (
    <AriaButton
      {...props}
      className={`${base} ${variants[variant]} ${compact ? '!min-h-9 !px-4 !py-1.5 !text-sm sm:!text-sm' : ''} ${className}`}
    />
  );
}

/** A link that looks like a secondary button, such as "Back" to another page. */
export const secondaryLinkClass =
  'inline-flex min-h-11 items-center justify-center gap-2 rounded-[var(--radius-control)] border ' +
  'border-line bg-surface px-5 py-2 text-base font-semibold !text-brand !no-underline ' +
  'transition-colors hover:border-brand sm:text-lg focus-visible:!bg-focus focus-visible:!text-ink';

/** The arrow shown before "Back". */
export function BackArrow() {
  return (
    <svg
      aria-hidden
      viewBox="0 0 24 24"
      className="size-4 shrink-0"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.2"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d="M19 12H5M11 6l-6 6 6 6" />
    </svg>
  );
}
