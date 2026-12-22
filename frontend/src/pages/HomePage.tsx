import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import { QuickTip } from '@/features/complaints/QuickTip';
import { KindChoices } from './HomeSections';

/** A magnifying glass: look the report up. */
const SEARCH_ICON = (
  <>
    <circle cx="11" cy="11" r="7" />
    <path d="M16 16l5 5" />
  </>
);
const STEPS = ['step1', 'step2', 'step3'] as const;

function LineIcon({ children, className = 'size-5' }: { children: ReactNode; className?: string }) {
  return (
    <svg
      aria-hidden
      viewBox="0 0 24 24"
      className={`${className} shrink-0`}
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      {children}
    </svg>
  );
}

/**
 * The one front door: a complaint (ቅሬታ) or a tip (ጥቆማ), each straight to its form, then checking
 * the status, with a quick anonymous tip beside them. Staff sign in from the header.
 */
export function HomePage() {
  const { t } = useTranslation();
  return (
    <div className="text-base">
      <section
        aria-labelledby="home-title"
        className="bg-brand-darker relative isolate overflow-hidden text-white"
      >
        {/* A soft glow and a faint grid, fading out towards the bottom. */}
        <div
          aria-hidden
          className="absolute inset-0 -z-10 bg-[radial-gradient(48rem_32rem_at_15%_0%,rgba(0,112,60,0.55),transparent),radial-gradient(40rem_28rem_at_100%_100%,rgba(0,90,48,0.6),transparent)]"
        />
        <div
          aria-hidden
          className="absolute inset-0 -z-10 bg-[linear-gradient(rgba(255,255,255,0.05)_1px,transparent_1px),linear-gradient(90deg,rgba(255,255,255,0.05)_1px,transparent_1px)] [mask-image:linear-gradient(180deg,black,transparent_85%)] bg-[size:44px_44px]"
        />
        <div className="wide-width grid items-start gap-10 py-12 sm:py-16 lg:grid-cols-[minmax(0,1fr)_minmax(0,25rem)] lg:gap-16 lg:py-20">
          <div>
            <p className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/10 px-3 py-1 text-xs font-semibold tracking-[0.08em] text-[#d4ebdd] uppercase">
              <span aria-hidden className="bg-logo-yellow size-1.5 rounded-full" />
              {t('home.eyebrow')}
            </p>
            <h1
              id="home-title"
              className="mt-5 text-[2.25rem] leading-[1.08] font-bold tracking-tight text-white sm:text-5xl"
            >
              {t('home.title')}
            </h1>
            <p className="mt-4 max-w-xl text-[1.0625rem] leading-relaxed text-[#cfe3d7]">
              {t('home.lead')}
            </p>
            <div className="mt-9">
              <KindChoices onBrand />
            </div>
            <div className="mt-7 flex flex-wrap items-center gap-x-4 gap-y-2 text-[0.9375rem]">
              <span className="text-[#cfe3d7]">{t('home.trackLead')}</span>
              <Link
                to="/complaints/track"
                className="focus-visible:!bg-focus focus-visible:!text-ink inline-flex min-h-10 items-center gap-2 rounded-full border border-white/30 bg-white/5 px-4 font-semibold !text-white no-underline transition-colors hover:bg-white/15"
              >
                <LineIcon className="size-4">{SEARCH_ICON}</LineIcon>
                {t('home.track')}
              </Link>
            </div>
          </div>
          <QuickTip />
        </div>
        {/* The three bands of the MoA logo close the hero. */}
        <div aria-hidden className="flex h-1">
          <span className="bg-logo-yellow flex-1" />
          <span className="bg-logo-green flex-1" />
          <span className="bg-logo-blue flex-1" />
        </div>
      </section>

      <section aria-labelledby="home-how" className="bg-page py-14 sm:py-20">
        <div className="wide-width">
          <div className="max-w-2xl">
            <p className="text-brand text-xs font-semibold tracking-[0.12em] uppercase">
              {t('home.howEyebrow')}
            </p>
            <h2 id="home-how" className="mt-2 text-2xl font-bold tracking-tight sm:text-3xl">
              {t('home.howTitle')}
            </h2>
          </div>
          <ol className="mt-10 grid gap-5 md:grid-cols-3">
            {STEPS.map((step, index) => (
              <li
                key={step}
                className="border-line-soft bg-surface border-t-brand rounded-[var(--radius-card)] border border-t-4 p-6 shadow-[0_1px_2px_rgba(16,24,40,0.05)]"
              >
                <span
                  aria-hidden
                  className="text-brand block text-4xl leading-none font-bold tabular-nums"
                >
                  {String(index + 1).padStart(2, '0')}
                </span>
                <h3 className="mt-4 text-[1.0625rem] font-semibold">{t(`home.${step}Title`)}</h3>
                <p className="text-ink-muted mt-2 text-[0.9375rem] leading-relaxed">
                  {t(`home.${step}Body`)}
                </p>
              </li>
            ))}
          </ol>
          <p className="border-line-soft bg-surface mt-5 flex items-center gap-4 rounded-[var(--radius-card)] border p-4 text-[0.9375rem] sm:px-6">
            <span
              aria-hidden
              className="bg-brand/10 text-brand inline-flex size-10 shrink-0 items-center justify-center rounded-full"
            >
              <LineIcon>
                <rect x="6" y="2" width="12" height="20" rx="2" />
                <path d="M11 18h2" />
              </LineIcon>
            </span>
            <span className="text-ink">{t('home.smsNote')}</span>
          </p>
        </div>
      </section>
    </div>
  );
}
