import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import { FarmlandScene } from '@/components/ui/FarmlandScene';
import { SectionTitle, WhatYouCanReport } from './HomeSections';

/** Large line drawings for the three steps, in the brand green. */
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

/** Scales of justice in a shield, with a leaf: fair handling, by the Ministry of Agriculture. */
function JusticeMark() {
  return (
    <svg aria-hidden viewBox="0 0 96 112" className="h-28 w-24 shrink-0">
      <path
        d="M48 6l38 14v30c0 26-17 45-38 56C27 95 10 76 10 50V20z"
        fill="none"
        stroke="#fff"
        strokeWidth="6"
        strokeLinejoin="round"
      />
      <g stroke="#fff" strokeWidth="4" strokeLinecap="round" fill="none">
        <path d="M48 30v44M34 74h28M28 40h40" />
        <path d="M28 40l-9 18h18zM68 40l-9 18h18z" />
      </g>
      <path d="M48 30a3 3 0 1 0 0.1 0" fill="#fff" />
      <path d="M70 108c-2-16 8-26 24-26 0 16-8 26-24 26z" fill="#4cb648" />
      <path d="M72 106c4-8 10-14 18-20" stroke="#2c7a2a" strokeWidth="2" fill="none" />
    </svg>
  );
}

/**
 * The one front door: start a complaint or track one. Staff sign in from the header link, so
 * nobody thinks they need an account to complain.
 */
export function HomePage() {
  const { t } = useTranslation();
  return (
    <>
      <section
        aria-labelledby="home-title"
        className="bg-brand relative isolate overflow-hidden text-white"
      >
        {/* The landscape fills the right of the band; a curved green edge blends it in. */}
        <div aria-hidden className="absolute inset-y-0 right-0 -z-10 hidden w-[38%] xl:block">
          <FarmlandScene className="size-full" />
          <svg
            viewBox="0 0 100 400"
            preserveAspectRatio="none"
            className="absolute inset-y-0 -left-px h-full w-28"
          >
            <path d="M0 0H100C40 120 30 280 0 400Z" fill="var(--color-brand)" />
            <path d="M100 0C40 120 30 280 0 400" stroke="#7cc243" strokeWidth="3" fill="none" />
          </svg>
        </div>

        <div className="wide-width flex items-center gap-8 py-10 sm:py-14 xl:pr-[calc(38vw-max(0px,(100vw-90rem)/2)+2rem)]">
          <div className="hidden items-center gap-8 min-[1400px]:flex">
            <JusticeMark />
            <span aria-hidden className="h-32 w-px bg-white/50" />
          </div>
          <div>
            <h1 id="home-title" className="heading-xl sm:text-4xl">
              {t('home.title')}
            </h1>
            <p className="lead mt-3 max-w-2xl">{t('home.lead')}</p>
            <div className="mt-7 flex flex-wrap items-center gap-x-5 gap-y-5">
              <Link
                to="/complaints/new"
                className="!text-brand-darker hover:bg-surface-muted focus-visible:!bg-focus inline-flex min-h-12 items-center gap-3 rounded-[var(--radius-card)] bg-white px-6 py-2.5 text-lg font-bold no-underline shadow-[0_2px_0_var(--color-brand-darker)] sm:text-2xl"
              >
                {t('home.start')}
                <svg aria-hidden viewBox="0 0 33 40" className="h-5 w-4 fill-current">
                  <path d="M0 0h13l20 20-20 20H0l20-20z" />
                </svg>
              </Link>
              <span aria-hidden className="hidden h-10 w-px bg-white/50 sm:block" />
              <Link
                to="/complaints/track"
                className="focus-visible:!text-ink inline-flex items-center gap-2 !text-white hover:!text-white"
              >
                <svg
                  aria-hidden
                  viewBox="0 0 24 24"
                  className="size-5 shrink-0"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                >
                  <path d="M4 20h16M7 20v-6M12 20V8M17 20v-9" />
                </svg>
                {t('home.alreadyLink')}
              </Link>
            </div>
          </div>
        </div>
      </section>

      <section aria-labelledby="home-how" className="bg-[#f6f9f7] py-10 sm:py-12">
        <div className="wide-width">
          <SectionTitle id="home-how">{t('home.howTitle')}</SectionTitle>
          <ol className="mt-8 grid gap-5 lg:grid-cols-3">
            {STEPS.map((step, index) => (
              <li
                key={step}
                className="border-line flex items-center gap-4 rounded-[var(--radius-card)] border bg-white p-5 shadow-[0_1px_3px_rgb(0_0_0/0.06)]"
              >
                <span
                  aria-hidden
                  className="bg-brand flex size-11 shrink-0 items-center justify-center rounded-full text-xl font-bold text-white"
                >
                  {index + 1}
                </span>
                <svg
                  aria-hidden
                  viewBox="0 0 48 48"
                  className="text-brand hidden size-14 shrink-0 min-[400px]:block"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2.5"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                >
                  {STEP_ICONS[step]}
                </svg>
                <p>
                  <strong className="block text-lg">{t(`home.${step}Title`)}</strong>
                  {step !== 'step3' && (
                    <span className="text-ink-muted">{t(`home.${step}Body`)}</span>
                  )}
                </p>
              </li>
            ))}
          </ol>
        </div>
      </section>
      <WhatYouCanReport />
    </>
  );
}
