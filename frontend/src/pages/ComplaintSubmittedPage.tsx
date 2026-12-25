import { type ReactNode, useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button as AriaButton } from 'react-aria-components';
import { Link, useBlocker, useLocation } from 'react-router';
import type { SubmittedComplaint } from '@/api/complaints';
import { Button, secondaryLinkClass } from '@/components/ui/Button';
import { publicCard } from '@/components/ui/PublicPage';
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

/** A link that looks like the main button. */
const primaryLinkClass =
  'inline-flex min-h-11 items-center justify-center rounded-[var(--radius-control)] border border-brand ' +
  'bg-brand px-5 py-2 text-base font-semibold !text-white !no-underline transition-colors ' +
  'hover:bg-brand-dark sm:text-lg focus-visible:!bg-focus focus-visible:!text-ink';

/** A small outlined button under the code. */
const copyButton =
  'inline-flex min-h-10 cursor-pointer items-center rounded-[var(--radius-control)] border border-line bg-white ' +
  'px-4 py-1 text-[0.9375rem] font-semibold text-brand-darker outline-none data-[hovered]:border-brand ' +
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
      <Shell>
        <div className="px-5 py-10 text-center sm:px-10">
          <h1 className="text-[1.5rem] leading-tight font-bold sm:text-[1.75rem]">
            {t('submitted.goneTitle')}
          </h1>
          <p className="text-ink-muted mx-auto mt-3 max-w-md">{t('submitted.goneBody')}</p>
          <div className="mt-6 flex flex-wrap justify-center gap-3">
            <Link to="/" className={secondaryLinkClass}>
              {t('submitted.another')}
            </Link>
            <Link to="/complaints/track" className={primaryLinkClass}>
              {t('submitted.trackLink')}
            </Link>
          </div>
        </div>
      </Shell>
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
    <Shell>
      {blocker.state === 'blocked' && (
        <div
          ref={reminder}
          tabIndex={-1}
          role="alert"
          className="border-error border-b border-l-[10px] bg-[#fbeae8] p-4 outline-none sm:px-6 print:hidden"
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

      <div className="px-5 pt-8 text-center sm:px-10 sm:pt-10">
        <span
          aria-hidden
          className="bg-brand mx-auto flex size-14 items-center justify-center rounded-full text-white ring-8 ring-[#e6f2ea]"
        >
          <svg
            viewBox="0 0 24 24"
            className="size-7"
            fill="none"
            stroke="currentColor"
            strokeWidth="3"
          >
            <path d="M5 12.5l4.5 4.5L19 7" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </span>
        <h1 className="mt-6 text-[1.75rem] leading-tight font-bold sm:text-[2rem]">
          {t('submitted.panelTitle')}
        </h1>
        <p className="text-ink-muted mt-1">
          {t('submitted.submittedOn', { date: formatDateTime(result.submittedAt, i18n.language) })}
        </p>
      </div>

      <div className="px-5 pt-6 sm:px-10">
        <div className="border-brand/40 rounded-[var(--radius-card)] border-2 border-dashed bg-[#f6faf7] px-4 py-5 text-center">
          <p className="text-ink-muted text-sm font-bold tracking-wide uppercase">
            {t('submitted.trackingLabel')}
          </p>
          <p
            className="text-brand-darker mt-2 font-mono text-[1.625rem] font-bold tracking-[0.12em] break-all sm:text-[2rem]"
            data-testid="tracking-code"
          >
            {result.trackingCode}
          </p>
          <div className="mt-4 flex flex-wrap justify-center gap-2 print:hidden">
            <AriaButton
              className={copyButton}
              onPress={() => void copy('tracking', result.trackingCode)}
            >
              {copied === 'tracking' ? t('submitted.copied') : t('submitted.copy')}
              <span className="sr-only"> {t('submitted.trackingLabel')}</span>
            </AriaButton>
            <AriaButton className={copyButton} onPress={saveFile}>
              {t('submitted.saveFile')}
            </AriaButton>
            <AriaButton className={copyButton} onPress={() => window.print()}>
              {t('submitted.print')}
            </AriaButton>
          </div>
        </div>
        <p className="sr-only" aria-live="polite">
          {copied ? t('submitted.copied') : ''}
        </p>

        <div className="border-logo-yellow/60 mt-4 flex gap-3 rounded-[var(--radius-control)] border bg-[#fff8e1] p-3 text-[0.9375rem]">
          <svg
            aria-hidden
            viewBox="0 0 24 24"
            className="mt-0.5 size-5 shrink-0 text-[#8a6100]"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
          >
            <circle cx="12" cy="12" r="9" />
            <path d="M12 7.5v5.5M12 16.5v.01" />
          </svg>
          <p>
            <span className="block font-semibold">{t('submitted.keepThese')}</span>
            <span className="text-ink-muted block">{t('submitted.keepTheseDetail')}</span>
          </p>
        </div>

        <div className="mt-5 print:hidden">
          <Checkbox
            id="saved-numbers"
            label={t('submitted.savedCheck')}
            checked={saved}
            onChange={setSaved}
          />
        </div>
      </div>

      <div className="border-line-soft border-t bg-[#fafbfc] px-5 py-6 sm:px-10">
        <h2 className="text-lg font-bold">{t('submitted.nextTitle')}</h2>
        <ol className="mt-4 space-y-3 text-[0.9375rem] sm:text-base">
          {(['next1', 'next2', 'next3'] as const).map((key, index) => (
            <li key={key} className="flex gap-3">
              <span
                aria-hidden
                className="bg-brand/10 text-brand inline-flex size-7 shrink-0 items-center justify-center rounded-full text-sm font-bold"
              >
                {index + 1}
              </span>
              <span className="pt-0.5">{t(`submitted.${key}`)}</span>
            </li>
          ))}
        </ol>
      </div>

      <div className="border-line-soft flex flex-col-reverse gap-3 border-t px-5 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-10 print:hidden">
        <Link to="/" className={secondaryLinkClass}>
          {t('submitted.another')}
        </Link>
        <Link to="/complaints/track" className={primaryLinkClass}>
          {t('submitted.trackLink')}
        </Link>
      </div>
    </Shell>
  );
}

/** The grey page with one white card in the middle. */
function Shell({ children }: { children: ReactNode }) {
  return (
    <div className="bg-page flex-1 px-4 py-8 sm:py-12">
      <div className={`${publicCard} mx-auto w-full max-w-2xl overflow-hidden`}>{children}</div>
    </div>
  );
}
