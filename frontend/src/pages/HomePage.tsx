import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';

const STEPS = ['step1', 'step2', 'step3'] as const;

/**
 * The one front door: a complaint for the public, tracking for people who already made one, and
 * a way in for Ministry staff. Public actions come first; staff sign-in is a quiet link, so nobody
 * thinks they need an account to complain.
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

      <div className="page-width grid gap-x-12 gap-y-10 py-10 sm:py-14 md:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
        <div>
          <h2 className="heading-l">{t('home.howTitle')}</h2>
          <ol className="mt-6 space-y-6">
            {STEPS.map((step, index) => (
              <li key={step} className="flex gap-4">
                <span
                  aria-hidden
                  className="border-brand text-brand flex size-10 shrink-0 items-center justify-center border-2 text-lg font-bold"
                >
                  {index + 1}
                </span>
                <div>
                  <h3 className="heading-m">{t(`home.${step}Title`)}</h3>
                  <p className="text-ink-muted mt-1">{t(`home.${step}Body`)}</p>
                </div>
              </li>
            ))}
          </ol>

          <h2 className="heading-l mt-12">{t('home.aboutTitle')}</h2>
          <ul className="mt-4 list-disc space-y-1 pl-6">
            <li>{t('home.useFor1')}</li>
            <li>{t('home.useFor2')}</li>
            <li>{t('home.useFor3')}</li>
          </ul>
        </div>

        <aside className="space-y-6" aria-label={t('home.asideLabel')}>
          <div className="border-brand bg-surface-muted border-t-4 p-5">
            <h2 className="heading-m">{t('home.alreadyTitle')}</h2>
            <p className="mt-2">{t('home.alreadyBody')}</p>
            <p className="mt-3">
              <Link to="/complaints/track">{t('home.alreadyLink')}</Link>
            </p>
          </div>
          <div className="border-rule border-t-4 p-5">
            <h2 className="heading-m">{t('home.staffTitle')}</h2>
            <p className="mt-2">{t('home.staffBody')}</p>
            <p className="mt-3">
              <Link to="/app/login">{t('home.staffLink')}</Link>
            </p>
          </div>
        </aside>
      </div>
    </>
  );
}
