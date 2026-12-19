import { useEffect, useRef } from 'react';
import { useTranslation } from 'react-i18next';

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
 * List of problems at the top of a form. Takes focus when shown, so screen reader and keyboard
 * users hear it first; each item moves focus to its field.
 */
export function ErrorSummary({ errors, message }: { errors: SummaryError[]; message?: string }) {
  const { t } = useTranslation();
  const ref = useRef<HTMLDivElement>(null);
  const signature = errors.map((e) => e.id).join() + (message ?? '');

  useEffect(() => {
    if (signature) ref.current?.focus();
  }, [signature]);

  if (errors.length === 0 && !message) return null;
  return (
    <div
      ref={ref}
      tabIndex={-1}
      role="alert"
      aria-labelledby="error-summary-title"
      className={
        'border-error focus-visible:outline-focus mb-8 border-4 p-4 outline-none focus-visible:outline-3 sm:p-5 ' +
        // Staff pages: a lighter, rounded box with a red edge on the left.
        'in-data-[area=staff]:rounded-[var(--radius-control)] in-data-[area=staff]:border in-data-[area=staff]:border-l-4 ' +
        'in-data-[area=staff]:focus-visible:outline-focus-ring in-data-[area=staff]:bg-[#fdf3f2] in-data-[area=staff]:focus-visible:outline-2'
      }
    >
      <h2 id="error-summary-title" className="heading-m">
        {t('common.errorSummaryTitle')}
      </h2>
      {message && <p className="mt-3">{message}</p>}
      {errors.length > 0 && (
        <ul className="mt-3 space-y-1.5">
          {errors.map((error) => (
            <li key={error.id}>
              <a
                href={`#${error.id}-field`}
                className="!text-error font-bold"
                onClick={(event) => {
                  event.preventDefault();
                  focusField(error.id);
                }}
              >
                {error.message}
              </a>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
