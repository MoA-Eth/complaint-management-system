import { type RefObject, useEffect, useSyncExternalStore } from 'react';
import { useTranslation } from 'react-i18next';
import { typeGeez } from '@/lib/geez';

/** Languages written in Ge'ez letters. */
const GEEZ_LANGUAGES = new Set(['am', 'ti']);

// One switch for the whole visit: turning it off in one field turns it off in all of them.
let on = true;
const listeners = new Set<() => void>();
const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => listeners.delete(listener);
};
const isOn = () => on;
function toggle() {
  on = !on;
  for (const listener of listeners) listener();
}

/**
 * Phonetic Ge'ez typing for a text field while Amharic or Tigrinya is chosen: Latin keys become
 * Ge'ez letters as they are typed (see lib/geez). Ge'ez typed on an Ethiopic keyboard, pasting and
 * the phone's own word suggestions are left alone.
 */
export function useGeezTyping(
  ref: RefObject<HTMLInputElement | HTMLTextAreaElement | null>,
  wanted = true,
) {
  const { i18n } = useTranslation();
  const switchedOn = useSyncExternalStore(subscribe, isOn);
  const available = wanted && GEEZ_LANGUAGES.has(i18n.language);
  const active = available && switchedOn;

  useEffect(() => {
    const field = ref.current;
    if (!field || !active) return;
    const onBeforeInput = (event: Event) => {
      if (!(event instanceof InputEvent)) return;
      if (event.isComposing || event.inputType !== 'insertText') return;
      const typed = event.data;
      if (!typed || typed.length !== 1) return;
      const start = field.selectionStart ?? field.value.length;
      const end = field.selectionEnd ?? start;
      const before = field.value.slice(0, start);
      const next = typeGeez(before, typed);
      if (next === before + typed) return;
      event.preventDefault();
      // Set the value the way typing does, so the form sees an ordinary change.
      const proto =
        field instanceof HTMLTextAreaElement
          ? HTMLTextAreaElement.prototype
          : HTMLInputElement.prototype;
      Object.getOwnPropertyDescriptor(proto, 'value')?.set?.call(
        field,
        next + field.value.slice(end),
      );
      field.dispatchEvent(new Event('input', { bubbles: true }));
      field.setSelectionRange(next.length, next.length);
    };
    field.addEventListener('beforeinput', onBeforeInput);
    return () => field.removeEventListener('beforeinput', onBeforeInput);
  }, [ref, active]);

  return { available, active, toggle };
}

/** ሀ while typing in Ge'ez letters, A while typing in Latin letters; pressing it switches. */
export function GeezToggle({ active, onToggle }: { active: boolean; onToggle: () => void }) {
  const { t } = useTranslation();
  return (
    <button
      type="button"
      onClick={onToggle}
      aria-pressed={active}
      aria-label={t('typing.geez')}
      title={t('typing.geez')}
      className={`focus-visible:!bg-focus focus-visible:!text-ink inline-flex h-8 min-w-11 shrink-0 items-center justify-center gap-1 rounded-md border px-2 text-[0.9375rem] font-semibold transition-colors focus-visible:outline-none ${
        active
          ? 'border-brand bg-brand text-white'
          : 'border-line text-ink-muted hover:border-brand bg-white'
      }`}
    >
      {active ? 'ሀ' : 'A'}
    </button>
  );
}
