import { useEffect, useRef } from 'react';

export interface SummaryError {
  /** The field id; its wrapper is `${id}-field`. */
  id: string;
  message: string;
}

/** Moves keyboard focus to the first input, button or option inside a field. */
export function focusField(id: string): void {
  const wrapper = document.getElementById(`${id}-field`);
  const target = wrapper?.querySelector<HTMLElement>('input, textarea, button, [tabindex]');
  wrapper?.scrollIntoView?.({ block: 'center' });
  target?.focus({ preventScroll: true });
}

/**
 * Errors are shown on the fields themselves (red edge, message just under the field). When a form
 * comes back with field errors, this moves focus to the first one, so keyboard and screen reader
 * users land on it and hear its message. A problem that belongs to no field (wrong password, the
 * server could not be reached) shows as a short red notice instead.
 */
export function ErrorSummary({ errors, message }: { errors: SummaryError[]; message?: string }) {
  const ref = useRef<HTMLParagraphElement>(null);
  // The ids of the fields with errors: focus moves only when this set changes, not on each render.
  const fields = errors.map((e) => e.id).join(',');

  useEffect(() => {
    const first = fields.split(',')[0];
    if (first) focusField(first);
    else if (message) ref.current?.focus();
  }, [fields, message]);

  if (!message) return null;
  return (
    <p
      ref={ref}
      tabIndex={-1}
      role="alert"
      className="border-error text-error mb-6 rounded-[var(--radius-control)] border border-l-4 bg-[#fdf3f2] px-4 py-3 text-base font-semibold outline-none"
    >
      {message}
    </p>
  );
}
