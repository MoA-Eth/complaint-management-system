import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';

export function StaffNotFoundPage() {
  const { t } = useTranslation();
  return (
    <section>
      <h1 className="text-2xl font-bold sm:text-3xl">{t('notFound.title')}</h1>
      <p className="mt-3">{t('staffErrors.notFound')}</p>
      <p className="mt-3">
        <Link to="/dashboard">{t('staffErrors.backToDashboard')}</Link>
      </p>
    </section>
  );
}
