import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import { QuickTip } from '@/features/complaints/QuickTip';
import { KIND_ICONS } from './HomeSections';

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
        <div className="wide-width grid items-center gap-8 py-8 sm:py-10 lg:grid-cols-[minmax(0,1fr)_minmax(0,24rem)] lg:gap-12">
          <div>
            <h1 id="home-title" className="heading-xl sm:text-4xl">
              {t('home.title')}
            </h1>
            <p className="lead mt-3 max-w-2xl">{t('home.lead')}</p>
            <div className="mt-6 flex flex-wrap gap-3">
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
          </div>
          <QuickTip />
        </div>
      </section>

      <section aria-labelledby="home-how" className="bg-[#f6f9f7] py-8">
        <div className="wide-width">
          <h2 id="home-how" className="text-xl font-bold">
            {t('home.howTitle')}
          </h2>
          <ol className="mt-4 grid gap-4 md:grid-cols-3">
            {STEPS.map((step, index) => (
              <li key={step} className="flex items-center gap-3">
                <span
                  aria-hidden
                  className="bg-brand flex size-8 shrink-0 items-center justify-center rounded-full font-bold text-white"
                >
                  {index + 1}
                </span>
                <span className="font-semibold">{t(`home.${step}Title`)}</span>
              </li>
            ))}
          </ol>
          <p className="text-ink-muted mt-5 text-sm">{t('home.smsNote')}</p>
        </div>
      </section>
    </>
  );
}
