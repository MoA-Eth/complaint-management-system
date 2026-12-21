import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import { QuickTip } from '@/features/complaints/QuickTip';
import { KIND_ICONS, SectionTitle } from './HomeSections';

/** Line drawings for the three steps, in the brand green. */
const STEP_ICONS: Record<'step1' | 'step2' | 'step3', ReactNode> = {
  // A form being filled in.
  step1: (
    <>
      <path d="M12 6h22v36H12z" />
      <path d="M17 14h12M17 21h12M17 28h6" />
      <path d="M40 20l4 4-14 14h-4v-4z" />
    </>
  ),
  // A shield with a tick: the reference keeps the report safe.
  step2: (
    <>
      <path d="M24 5l15 6v11c0 10-6.5 17-15 21-8.5-4-15-11-15-21V11z" />
      <path d="M17 24l5 5 9-10" />
    </>
  ),
  // A magnifying glass: look the report up.
  step3: (
    <>
      <circle cx="20" cy="20" r="12" />
      <path d="M29 29l12 12M36 6l-2 4M41 12l-4 1" />
    </>
  ),
};
const STEPS = ['step1', 'step2', 'step3'] as const;

const heroButton =
  'inline-flex min-h-12 items-center gap-2 rounded-[var(--radius-control)] px-5 py-2.5 text-lg font-bold no-underline focus-visible:!bg-focus focus-visible:!text-ink';

function KindIcon({ kind }: { kind: keyof typeof KIND_ICONS }) {
  return (
    <svg
      aria-hidden
      viewBox="0 0 32 32"
      className="size-6 shrink-0"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.4"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      {KIND_ICONS[kind]}
    </svg>
  );
}

/**
 * The one front door: make a complaint, report wrongdoing, or track a report, with a quick
 * anonymous tip beside them. Staff sign in from the header link, so nobody thinks they need an
 * account to complain.
 */
export function HomePage() {
  const { t } = useTranslation();
  return (
    <>
      <section aria-labelledby="home-title" className="bg-brand text-white">
        <div className="wide-width grid items-center gap-8 py-10 sm:py-14 lg:grid-cols-[minmax(0,1fr)_minmax(0,26rem)] lg:gap-12">
          <div>
            <p className="text-sm font-bold tracking-wider text-[#cde8c0] uppercase">
              {t('home.eyebrow')}
            </p>
            <h1 id="home-title" className="heading-xl mt-3 sm:text-5xl">
              {t('home.title')}
            </h1>
            <p className="lead mt-4 max-w-2xl">{t('home.lead')}</p>
            <div className="mt-7 flex flex-wrap gap-3">
              <Link
                to="/complaints/new/complaint"
                className={`${heroButton} !text-brand-darker hover:bg-surface-muted bg-white shadow-[0_2px_0_var(--color-brand-darker)]`}
              >
                <KindIcon kind="complaint" />
                {t('home.complaint')}
              </Link>
              <Link
                to="/complaints/new/tip"
                className={`${heroButton} !text-brand-darker hover:bg-surface-muted bg-white shadow-[0_2px_0_var(--color-brand-darker)]`}
              >
                <KindIcon kind="tip" />
                {t('home.tip')}
              </Link>
              <Link
                to="/complaints/track"
                className={`${heroButton} border-2 border-white/70 !text-white hover:bg-white/10`}
              >
                <svg
                  aria-hidden
                  viewBox="0 0 24 24"
                  className="size-5 shrink-0"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2.4"
                  strokeLinecap="round"
                >
                  <circle cx="11" cy="11" r="7" />
                  <path d="M16 16l5 5" />
                </svg>
                {t('home.track')}
              </Link>
            </div>
            <p className="mt-5 max-w-2xl text-white/90">{t('home.kindsHint')}</p>
          </div>
          <QuickTip />
        </div>
      </section>

      <section aria-labelledby="home-how" className="bg-[#f6f9f7] py-10 sm:py-12">
        <div className="wide-width">
          <SectionTitle id="home-how">{t('home.howTitle')}</SectionTitle>
          <ol className="mt-8 grid gap-4 md:grid-cols-3">
            {STEPS.map((step, index) => (
              <li
                key={step}
                className="border-line rounded-[var(--radius-card)] border bg-white p-5 shadow-[0_1px_3px_rgb(0_0_0/0.06)]"
              >
                <p className="text-brand flex items-center gap-2 font-bold">
                  <svg
                    aria-hidden
                    viewBox="0 0 48 48"
                    className="size-7 shrink-0"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="3"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  >
                    {STEP_ICONS[step]}
                  </svg>
                  <span aria-hidden>{String(index + 1).padStart(2, '0')}</span>
                </p>
                <h3 className="mt-3 text-lg font-bold">{t(`home.${step}Title`)}</h3>
                <p className="text-ink-muted mt-1">{t(`home.${step}Body`)}</p>
              </li>
            ))}
          </ol>
          <p className="mt-5 flex items-start gap-3 rounded-[var(--radius-card)] bg-[#e6f2ea] px-4 py-3">
            <svg
              aria-hidden
              viewBox="0 0 24 24"
              className="text-brand mt-0.5 size-5 shrink-0"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.2"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <rect x="6" y="2" width="12" height="20" rx="2" />
              <path d="M11 18h2" />
            </svg>
            {t('home.smsNote')}
          </p>
        </div>
      </section>
    </>
  );
}
