/**
 * Shared field styles: a thin slate border with slightly rounded corners, navy on hover, and a
 * 2px blue edge while focused (the inset shadow adds the second pixel, so nothing shifts).
 * A field with an error gets a red edge and its message in red just under the field.
 */
export const fieldGroup = (_invalid: boolean) => 'mb-6 sm:mb-8';

export const labelClass = 'block text-base font-semibold sm:text-lg';
export const legendClass = 'mb-2 block text-lg font-bold sm:text-2xl';
// pre-line: a hint can hold a second paragraph after a blank line.
export const hintClass = 'mt-1 block whitespace-pre-line text-base text-ink-muted sm:text-lg';
export const errorClass = 'mt-1.5 block text-sm font-semibold text-error sm:text-base';

/** Border and focus states, without size or spacing; for inputs and select buttons. */
export const fieldStates = (invalid: boolean) =>
  'rounded-[var(--radius-control)] border bg-surface text-ink outline-none transition-colors ' +
  'placeholder:text-ink-muted/80 ' +
  // A field with an error stays red while focused, so the problem is still marked on the field.
  (invalid
    ? 'border-error shadow-[inset_0_0_0_1px_var(--color-error)] focus:border-error '
    : 'border-field data-[hovered]:border-field-hover hover:border-field-hover ' +
      'data-[focused]:border-focus-ring data-[focused]:shadow-[inset_0_0_0_1px_var(--color-focus-ring)] ' +
      'data-[focus-visible]:border-focus-ring data-[focus-visible]:shadow-[inset_0_0_0_1px_var(--color-focus-ring)] ') +
  'data-[disabled]:bg-line-soft data-[disabled]:text-ink-muted';

export const inputClass = (invalid: boolean) =>
  `mt-2 block w-full min-h-11 px-3 py-2 text-base sm:text-lg ${fieldStates(invalid)}`;

/**
 * The square of a checkbox or circle of a radio button. A ticked checkbox fills with the brand
 * colour (white tick); a chosen radio keeps a white circle with a brand edge and dot.
 */
export const choiceBoxClass = ({
  invalid,
  isSelected,
  isFocusVisible,
  isHovered,
  round,
}: {
  invalid: boolean;
  isSelected: boolean;
  isFocusVisible: boolean;
  isHovered?: boolean;
  round?: boolean;
}) =>
  'mt-0.5 flex size-7 shrink-0 items-center justify-center border-2 transition-colors ' +
  (round ? 'rounded-full ' : 'rounded-[var(--radius-control)] ') +
  (isSelected && !round
    ? 'border-brand bg-brand text-white '
    : 'bg-surface ' +
      (isSelected
        ? 'border-brand '
        : invalid
          ? 'border-error '
          : isHovered
            ? 'border-field-hover '
            : 'border-field ')) +
  (isFocusVisible ? 'outline-2 outline-offset-2 outline-focus-ring' : '');
