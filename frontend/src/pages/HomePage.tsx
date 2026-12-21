import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import { QuickTip } from '@/features/complaints/QuickTip';

/** Small line icons for the three steps. */
const STEP_ICONS: Record<'step1' | 'step2' | 'step3', ReactNode> = {
  // A form.
  step1: <path d="M6 3h12v18H6zM9 8h6M9 12h6M9 16h3" />,
  // A tick: the reference is saved.
  step2: <path d="M5 12.5l4.5 4.5L19 7" />,
  // A magnifying glass: look the report up.
  step3: (
    <>
      <circle cx="11" cy="11" r="7" />
      <path d="M16 16l5 5" />
    </>
  ),
};
const STEPS = ['step1', 'step2', 'step3'] as const;

const heroButton =
  'inline-flex min-h-12 items-center gap-2 rounded-[var(--radius-control)] px-5 py-2.5 font-semibold no-underline focus-visible:!bg-focus focus-visible:!text-ink';

function LineIcon({ children, className = 'size-5' }: { children: ReactNode; className?: string }) {
  return (
    <svg
      aria-hidden
      viewBox="0 0 24 24"
      className={`${className} shrink-0`}
      fill="none"
      stroke="currentColor"
      strokeWidth="2.2"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      {children}
    </svg>
  );
}

/**
 * The one front door: make a complaint, report wrongdoing, or track a report, with a quick
 * anonymous tip beside them. Staff sign in from the footer link, so nobody thinks they need an
 * account to complain.
 */
export function HomePage() {
  const { t } = useTranslation();
  return (
    <>
      <section aria-labelledby="home-title" className="bg-brand text-white">
        <div className="wide-width grid items-center gap-10 py-12 sm:py-16 lg:grid-cols-[minmax(0,1fr)_minmax(0,26rem)] lg:gap-16">
          <div>
            <p className="text-sm font-bold tracking-[0.12em] text-[#cde8c0] uppercase">
              {t('home.eyebrow')}
            </p>
            <h1 id="home-title" className="mt-4 text-4xl leading-[1.1] font-bold sm:text-6xl">
              <span className="block">{t('home.titleLine1')}</span>{' '}
              <span className="block">{t('home.titleLine2')}</span>
            </h1>
            <p className="mt-5 max-w-2xl text-lg text-white/90 sm:text-xl">{t('home.lead')}</p>
            <div className="mt-8 flex flex-wrap gap-3">
              <Link
                to="/complaints/new"
                className={`${heroButton} !text-brand-darker hover:bg-surface-muted bg-white`}
              >
                <LineIcon>
                  <path d="M12 5v14M5 12h14" />
                </LineIcon>
                {t('header.report')}
              </Link>
              <Link
                to="/complaints/track"
                className={`${heroButton} bg-brand-darker/60 hover:bg-brand-darker/80 !text-white`}
              >
                <LineIcon>{STEP_ICONS.step3}</LineIcon>
                {t('home.track')}
              </Link>
            </div>
          </div>
          <QuickTip />
        </div>
      </section>

      <section aria-labelledby="home-how" className="bg-[#f6f9f7] py-12 sm:py-14">
        <div className="wide-width">
          <p className="text-brand text-sm font-bold tracking-[0.12em] uppercase">
            {t('home.howEyebrow')}
          </p>
          <h2 id="home-how" className="mt-2 text-3xl font-bold sm:text-4xl">
            {t('home.howTitle')}
          </h2>
          <ol className="mt-6 grid gap-4 md:grid-cols-3">
            {STEPS.map((step, index) => (
              <li
                key={step}
                className="border-line rounded-[var(--radius-card)] border bg-white p-5"
              >
                <p className="text-brand flex items-center gap-2 text-sm font-bold">
                  <LineIcon>{STEP_ICONS[step]}</LineIcon>
                  <span aria-hidden>{String(index + 1).padStart(2, '0')}</span>
                </p>
                <h3 className="mt-3 text-lg font-bold">{t(`home.${step}Title`)}</h3>
                <p className="text-ink-muted mt-1">{t(`home.${step}Body`)}</p>
              </li>
            ))}
          </ol>
          <p className="text-brand-darker mt-4 flex items-center gap-3 rounded-[var(--radius-card)] bg-[#e6f2ea] px-4 py-3 font-semibold">
            <LineIcon>
              <rect x="6" y="2" width="12" height="20" rx="2" />
              <path d="M11 18h2" />
            </LineIcon>
            {t('home.smsNote')}
          </p>
        </div>
      </section>
    </>
  );
}
