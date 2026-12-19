import { Button as AriaButton, type ButtonProps as AriaButtonProps } from 'react-aria-components';

type Variant = 'primary' | 'secondary';

const base =
  'relative inline-flex min-h-11 items-center justify-center px-4 py-2 text-base font-semibold ' +
  'cursor-default select-none transition-colors sm:text-lg ' +
  'data-[disabled]:opacity-60 ' +
  // Keyboard focus: yellow fill, dark bottom edge (matches links).
  'outline-none data-[focus-visible]:bg-focus data-[focus-visible]:text-ink ' +
  'data-[focus-visible]:shadow-[0_2px_0_var(--color-ink)]';

const variants: Record<Variant, string> = {
  primary:
    'bg-brand text-white shadow-[0_2px_0_var(--color-brand-darker)] ' +
    'data-[hovered]:bg-brand-dark data-[pressed]:translate-y-0.5 data-[pressed]:shadow-none',
  secondary:
    'bg-surface-muted text-ink shadow-[0_2px_0_#858686] ' +
    'data-[hovered]:bg-[#dbdad9] data-[pressed]:translate-y-0.5 data-[pressed]:shadow-none',
};

export interface ButtonProps extends Omit<AriaButtonProps, 'className'> {
  variant?: Variant;
  className?: string;
}

export function Button({ variant = 'primary', className = '', ...props }: ButtonProps) {
  return <AriaButton {...props} className={`${base} ${variants[variant]} ${className}`} />;
}
