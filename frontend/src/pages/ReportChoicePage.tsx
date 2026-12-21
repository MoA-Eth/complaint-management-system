import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import { KindChoices } from './HomeSections';

/** /complaints/new: complaint or whistleblower tip, before either form starts. */
export function ReportChoicePage() {
  const { t } = useTranslation();
  return (
    <div className="max-w-3xl">
      <Link to="/" className="mb-6 inline-block text-base">
        ‹ {t('common.back')}
      </Link>
      <h1 className="heading-l mb-4">{t('submit.chooseTitle')}</h1>
      <p className="mb-8 text-lg">{t('submit.chooseLead')}</p>
      <KindChoices />
    </div>
  );
}
