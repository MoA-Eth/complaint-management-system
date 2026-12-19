import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';

/** Start page: what the service is for, what to expect, and the two things people come to do. */
export function HomePage() {
  const { t } = useTranslation();
  return (
    <div className="max-w-2xl">
      <h1 className="heading-xl">{t('home.title')}</h1>
      <p className="lead mt-5">{t('home.lead')}</p>

      <p className="mt-6">{t('home.useThisServiceTo')}</p>
      <ul className="mt-2 list-disc space-y-1 pl-6">
        <li>{t('home.useFor1')}</li>
        <li>{t('home.useFor2')}</li>
        <li>{t('home.useFor3')}</li>
      </ul>

      <Link
        to="/complaints/new"
        className="bg-brand hover:bg-brand-dark focus-visible:!bg-focus focus-visible:!text-ink mt-8 inline-flex min-h-12 items-center gap-3 px-5 py-2 text-lg font-bold !text-white no-underline shadow-[0_2px_0_var(--color-brand-darker)] sm:text-2xl"
      >
        {t('home.start')}
        <svg aria-hidden viewBox="0 0 33 40" className="h-5 w-4 fill-current">
          <path d="M0 0h13l20 20-20 20H0l20-20z" />
        </svg>
      </Link>

      <h2 className="heading-m mt-12">{t('home.beforeYouStart')}</h2>
      <ul className="mt-3 list-disc space-y-1 pl-6">
        <li>{t('home.before1')}</li>
        <li>{t('home.before2')}</li>
        <li>{t('home.before3')}</li>
      </ul>

      <div className="border-brand mt-12 border-t-4 pt-5">
        <h2 className="heading-m">{t('home.alreadyTitle')}</h2>
        <p className="mt-3">
          <Link to="/complaints/track">{t('home.alreadyLink')}</Link>
        </p>
      </div>
    </div>
  );
}
