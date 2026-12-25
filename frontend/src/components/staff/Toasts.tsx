import { useSyncExternalStore } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';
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
type Tone = 'success' | 'error' | 'info';
interface Toast {
  id: number;
  tone: Tone;
  message: string;
  /** A link to act on it, e.g. "Open case". */
  link?: { label: string; to: string };
}

const SUCCESS_MS = 5000;
/** Notifications stay a little longer, so there is time to open the case. */
const INFO_MS = 10_000;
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

function show(tone: Tone, message: string, link?: Toast['link']) {
  const id = nextId++;
  // The same message twice in a row (a double click) shows once.
  toasts = [
    ...toasts.filter((item) => item.message !== message),
    { id, tone, message, link },
  ].slice(-MAX_SHOWN);
  emit();
  if (tone !== 'error') setTimeout(() => dismiss(id), tone === 'info' ? INFO_MS : SUCCESS_MS);
}

export const toast = {
  success: (message: string) => show('success', message),
  error: (message: string) => show('error', message),
  /** Something new for you, such as a notification, with a link to it. */
  info: (message: string, link?: Toast['link']) => show('info', message, link),
};

const toneStyle: Record<Tone, { border: string; icon: 'check' | 'info' | 'bell'; color: string }> =
  {
    success: { border: 'border-[#1a7f4b]', icon: 'check', color: 'text-[#1a7f4b]' },
    error: { border: 'border-error', icon: 'info', color: 'text-error' },
    info: { border: 'border-link', icon: 'bell', color: 'text-link' },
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
      {(['success', 'error'] as const).map((region) => (
        <div
          key={region}
          // Live regions without a role: they sit empty on every page, and an empty "alert"
          // would be mistaken for one by assistive technology and tests.
          aria-live={region === 'error' ? 'assertive' : 'polite'}
          aria-atomic="false"
          className="flex w-full flex-col items-end gap-2 sm:w-[26rem]"
        >
          {items
            .filter((item) => (region === 'error') === (item.tone === 'error'))
            .map((item) => (
              <div
                key={item.id}
                className={
                  'pointer-events-auto flex min-h-[4.5rem] w-full items-center gap-3 rounded-[var(--radius-control)] border-l-4 bg-white py-3 pr-2 pl-4 shadow-lg ring-1 ring-black/5 ' +
                  toneStyle[item.tone].border
                }
              >
                <Icon
                  name={toneStyle[item.tone].icon}
                  className={`size-6 shrink-0 ${toneStyle[item.tone].color}`}
                />
                <div className="min-w-0 flex-1 py-2">
                  <p className="leading-snug break-words">{item.message}</p>
                  {item.link && (
                    <Link
                      to={item.link.to}
                      onClick={() => dismiss(item.id)}
                      className="text-sm font-semibold"
                    >
                      {item.link.label}
                    </Link>
                  )}
                </div>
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
