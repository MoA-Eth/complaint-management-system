import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';

const STEPS = ['step1', 'step2', 'step3'] as const;

/**
 * The one front door: start a complaint or track one. Staff sign in from the header link, so
 * nobody thinks they need an account to complain.
 */
export function HomePage() {
  const { t } = useTranslation();
  return (
    <>
      <section aria-labelledby="home-title" className="bg-brand text-white">
        <div className="page-width py-10 sm:py-14">
          <h1 id="home-title" className="heading-xl max-w-2xl sm:text-5xl">
            {t('home.title')}
          </h1>
          <p className="lead mt-5 max-w-2xl">{t('home.lead')}</p>
          <div className="mt-8 flex flex-wrap items-center gap-x-8 gap-y-5">
            <Link
              to="/complaints/new"
              className="!text-brand-darker hover:bg-surface-muted focus-visible:!bg-focus inline-flex min-h-12 items-center gap-3 bg-white px-5 py-2 text-lg font-bold no-underline shadow-[0_2px_0_var(--color-brand-darker)] sm:text-2xl"
            >
              {t('home.start')}
              <svg aria-hidden viewBox="0 0 33 40" className="h-5 w-4 fill-current">
                <path d="M0 0h13l20 20-20 20H0l20-20z" />
              </svg>
            </Link>
            <Link
              to="/complaints/track"
              className="focus-visible:!text-ink !text-white hover:!text-white"
            >
              {t('home.alreadyLink')}
            </Link>
          </div>
        </div>
      </section>

      <section aria-labelledby="home-how" className="page-width py-10 sm:py-12">
        <h2 id="home-how" className="heading-m">
          {t('home.howTitle')}
        </h2>
        <ol className="mt-5 grid gap-6 sm:grid-cols-3">
          {STEPS.map((step, index) => (
            <li key={step} className="flex gap-3">
              <span
                aria-hidden
                className="border-brand text-brand flex size-9 shrink-0 items-center justify-center border-2 font-bold"
              >
                {index + 1}
              </span>
              <p>{t(`home.${step}`)}</p>
            </li>
          ))}
        </ol>
      </section>
    </>
  );
}
