import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';

export function NotFoundPage() {
  const { t } = useTranslation();
  return (
    <div className="max-w-2xl">
      <h1 className="heading-xl">{t('notFound.title')}</h1>
      <p className="mt-5">{t('notFound.body')}</p>
      <p className="mt-5">
        <Link to="/">{t('notFound.home')}</Link>
      </p>
    </div>
  );
}
