/** Shared field styles: thick dark borders, square corners, error bar on the left. */
export const fieldGroup = (invalid: boolean) =>
  `mb-6 sm:mb-8 ${invalid ? 'border-l-4 border-error pl-3 sm:pl-4' : ''}`;

export const labelClass = 'block text-base font-semibold sm:text-lg';
export const legendClass = 'mb-2 block text-lg font-bold sm:text-2xl';
export const hintClass = 'mt-1 block text-base text-ink-muted sm:text-lg';
export const errorClass = 'mt-1 block text-base font-bold text-error sm:text-lg';

export const inputClass = (invalid: boolean) =>
  'mt-2 block w-full min-h-11 border-2 bg-surface px-2 py-1.5 text-base text-ink sm:text-lg ' +
  'rounded-[var(--radius-control)] outline-none ' +
  'data-[focused]:outline-3 data-[focused]:outline-focus data-[focused]:outline-offset-0 ' +
  'data-[focused]:shadow-[inset_0_0_0_2px_var(--color-ink)] ' +
  (invalid ? 'border-error' : 'border-rule-strong');
