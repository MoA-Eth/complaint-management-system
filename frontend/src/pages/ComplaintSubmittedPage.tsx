import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button as AriaButton } from 'react-aria-components';
import { Link, useBlocker, useLocation } from 'react-router';
import type { SubmittedComplaint } from '@/api/complaints';
import { Button } from '@/components/ui/Button';
import { Checkbox } from '@/components/ui/Checkbox';
import { formatDateTime } from '@/lib/format';
import { isRecord } from '@/lib/guards';

function isSubmitted(value: unknown): value is SubmittedComplaint {
  return (
    isRecord(value) &&
    typeof value.referenceNumber === 'string' &&
    typeof value.trackingCode === 'string' &&
    typeof value.submittedAt === 'string'
  );
}

/** Copies text, saying "Copied" on the button for a moment. */
function useCopy() {
  const [copied, setCopied] = useState<string | null>(null);
  useEffect(() => {
    if (!copied) return undefined;
    const timer = setTimeout(() => setCopied(null), 2500);
    return () => clearTimeout(timer);
  }, [copied]);
  const copy = async (key: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(key);
    } catch {
      setCopied(null);
    }
  };
  return { copied, copy };
}

/** A small outlined button beside the code. */
const copyButton =
  'inline-flex min-h-10 items-center rounded-[var(--radius-control)] border border-line bg-white ' +
  'px-4 py-1 text-base font-semibold text-brand-darker outline-none data-[hovered]:border-brand ' +
  'data-[focus-visible]:outline-3 data-[focus-visible]:outline-offset-2 data-[focus-visible]:outline-focus';

/**
 * Shows the tracking code once; the code alone is used to check the report. The reference number
 * is shown on the status page, which the code opens. The result arrives in router state (memory only), so after a reload
 * or on a shared computer the code is gone, by design. Everyone, anonymous or not, gets ways to
 * keep it (copy, save as a file, print) and a reminder before leaving the page.
 */
export function ComplaintSubmittedPage() {
  const { t, i18n } = useTranslation();
  const state: unknown = useLocation().state;
  const result = isRecord(state) ? state.result : undefined;
  const submitted = isSubmitted(result);
  const [saved, setSaved] = useState(false);
  const { copied, copy } = useCopy();
  const reminder = useRef<HTMLDivElement>(null);

  // Leaving within the site: ask first until they say they have kept the numbers.
  const blocker = useBlocker(submitted && !saved);
  useEffect(() => {
    if (blocker.state === 'blocked') reminder.current?.focus();
  }, [blocker.state]);
  // Closing or reloading the tab: the browser's own "leave this page?" question.
  useEffect(() => {
    if (!submitted || saved) return undefined;
    const warn = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [submitted, saved]);

  if (!submitted) {
    return (
      <div className="max-w-2xl">
        <h1 className="heading-xl">{t('submitted.goneTitle')}</h1>
        <p className="mt-5">{t('submitted.goneBody')}</p>
        <p className="mt-5">
          <Link to="/complaints/track">{t('submitted.trackLink')}</Link>
        </p>
      </div>
    );
  }

  const trackUrl = `${window.location.origin}/complaints/track`;
  const summary = [
    `${t('submitted.trackingLabel')}: ${result.trackingCode}`,
    `${t('submitted.checkAt')}: ${trackUrl}`,
    t('submitted.submittedOn', { date: formatDateTime(result.submittedAt, i18n.language) }),
  ].join('\n');

  const saveFile = () => {
    const url = URL.createObjectURL(new Blob([`${summary}\n`], { type: 'text/plain' }));
    const link = document.createElement('a');
    link.href = url;
    link.download = 'tracking-code.txt';
    link.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="max-w-2xl">
      {blocker.state === 'blocked' && (
        <div
          ref={reminder}
          tabIndex={-1}
          role="alert"
          className="border-error mb-6 border-l-[10px] bg-[#fbeae8] p-4 outline-none print:hidden"
        >
          <p className="font-bold">{t('submitted.leaveTitle')}</p>
          <p className="mt-2">{t('submitted.leaveBody')}</p>
          <div className="mt-4 flex flex-wrap gap-3">
            <Button onPress={() => blocker.reset()}>{t('submitted.stay')}</Button>
            <Button variant="secondary" onPress={() => blocker.proceed()}>
              {t('submitted.leaveAnyway')}
            </Button>
          </div>
        </div>
      )}

      <span
        aria-hidden
        className="text-brand-darker flex size-12 items-center justify-center rounded-[var(--radius-card)] bg-[#e6f2ea]"
      >
        <svg
          viewBox="0 0 24 24"
          className="size-7"
          fill="none"
          stroke="currentColor"
          strokeWidth="2.5"
        >
          <path d="M5 12.5l4.5 4.5L19 7" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </span>
      <h1 className="heading-xl mt-5">{t('submitted.panelTitle')}</h1>
      <p className="text-ink-muted mt-2">
        {t('submitted.submittedOn', { date: formatDateTime(result.submittedAt, i18n.language) })}
      </p>

      <div className="border-line mt-6 rounded-[var(--radius-card)] border bg-white p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="min-w-0">
            <p className="text-ink-muted text-sm font-bold tracking-wide uppercase">
              {t('submitted.trackingLabel')}
            </p>
            <p
              className="text-brand-darker mt-1 font-mono text-2xl font-bold tracking-[0.15em] break-all sm:text-3xl"
              data-testid="tracking-code"
            >
              {result.trackingCode}
            </p>
          </div>
          <AriaButton
            className={`${copyButton} print:hidden`}
            onPress={() => void copy('tracking', result.trackingCode)}
          >
            {copied === 'tracking' ? t('submitted.copied') : t('submitted.copy')}
            <span className="sr-only"> {t('submitted.trackingLabel')}</span>
          </AriaButton>
        </div>
        <div className="border-line mt-4 border-t pt-4">
          <p className="font-bold">{t('submitted.keepThese')}</p>
          <p className="mt-1">{t('submitted.keepTheseDetail')}</p>
        </div>
      </div>

      <div className="mt-6 flex flex-wrap gap-3 print:hidden">
        <Button variant="secondary" onPress={saveFile}>
          {t('submitted.saveFile')}
        </Button>
        <Button variant="secondary" onPress={() => window.print()}>
          {t('submitted.print')}
        </Button>
      </div>
      <p className="sr-only" aria-live="polite">
        {copied ? t('submitted.copied') : ''}
      </p>

      <div className="mt-8 print:hidden">
        <Checkbox
          id="saved-numbers"
          label={t('submitted.savedCheck')}
          checked={saved}
          onChange={setSaved}
        />
      </div>

      <h2 className="heading-m mt-4">{t('submitted.nextTitle')}</h2>
      <p className="mt-3">{t('submitted.next1')}</p>
      <p className="mt-3">{t('submitted.next2')}</p>
      <p className="mt-3">{t('submitted.next3')}</p>
      <p className="mt-6 print:hidden">
        <Link to="/complaints/track">{t('submitted.trackLink')}</Link>
      </p>
      <p className="mt-3 print:hidden">
        <Link to="/complaints/new">{t('submitted.another')}</Link>
      </p>
    </div>
  );
}
