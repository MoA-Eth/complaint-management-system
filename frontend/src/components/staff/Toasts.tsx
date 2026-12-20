import { useSyncExternalStore } from 'react';
import { useTranslation } from 'react-i18next';
import { IconButton } from './controls';
import { Icon } from './Icon';

/**
 * Short notices after an action: "Registered", "Changes saved", or why it failed.
 *
 *   toast.success(t('users.saved'));
 *   toast.error(errorMessage(t, error));
 *
 * Successes go after a few seconds; failures stay until dismissed, so nobody misses one.
 * Screen readers hear successes politely and failures straight away.
 */
type Tone = 'success' | 'error';
interface Toast {
  id: number;
  tone: Tone;
  message: string;
}

const SUCCESS_MS = 5000;
const MAX_SHOWN = 3;

let toasts: Toast[] = [];
let nextId = 1;
const listeners = new Set<() => void>();
const emit = () => {
  for (const listener of listeners) listener();
};

function dismiss(id: number) {
  toasts = toasts.filter((item) => item.id !== id);
  emit();
}

function show(tone: Tone, message: string) {
  const id = nextId++;
  // The same message twice in a row (a double click) shows once.
  toasts = [...toasts.filter((item) => item.message !== message), { id, tone, message }].slice(
    -MAX_SHOWN,
  );
  emit();
  if (tone === 'success') setTimeout(() => dismiss(id), SUCCESS_MS);
}

export const toast = {
  success: (message: string) => show('success', message),
  error: (message: string) => show('error', message),
};

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => listeners.delete(listener);
};
const snapshot = () => toasts;

/** Place once, in the staff layout. */
export function ToastRegion() {
  const { t } = useTranslation();
  const items = useSyncExternalStore(subscribe, snapshot, snapshot);
  return (
    <div className="pointer-events-none fixed right-4 bottom-4 left-4 z-50 flex flex-col items-end gap-2 sm:left-auto print:hidden">
      {/* Two live regions: polite for successes, assertive for failures. */}
      {(['success', 'error'] as const).map((tone) => (
        <div
          key={tone}
          // Live regions without a role: they sit empty on every page, and an empty "alert"
          // would be mistaken for one by assistive technology and tests.
          aria-live={tone === 'error' ? 'assertive' : 'polite'}
          aria-atomic="false"
          className="flex w-full flex-col items-end gap-2 sm:w-96"
        >
          {items
            .filter((item) => item.tone === tone)
            .map((item) => (
              <div
                key={item.id}
                className={
                  'pointer-events-auto flex w-full items-start gap-3 rounded-[var(--radius-control)] border-l-4 bg-white py-2 pr-2 pl-4 shadow-lg ring-1 ring-black/5 ' +
                  (tone === 'success' ? 'border-[#1a7f4b]' : 'border-error')
                }
              >
                <Icon
                  name={tone === 'success' ? 'check' : 'info'}
                  className={`mt-2.5 size-5 shrink-0 ${tone === 'success' ? 'text-[#1a7f4b]' : 'text-error'}`}
                />
                <p className="min-w-0 flex-1 py-2 break-words">{item.message}</p>
                <IconButton
                  icon="close"
                  label={t('staffErrors.dismiss')}
                  onPress={() => dismiss(item.id)}
                />
              </div>
            ))}
        </div>
      ))}
    </div>
  );
}
