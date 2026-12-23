import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import { Icon, type IconName } from '@/components/staff/Icon';
import { PageHeader } from '@/components/staff/controls';
import { SmsStatusCard } from '@/components/staff/SmsStatusCard';

/**
 * Everything administrators configure without a developer (BRD section 13: Administration).
 * Sections that are not built yet are listed so people can see what is coming, without links.
 */
const AVAILABLE: {
  to: string;
  icon: IconName;
  key: 'users' | 'categories' | 'workUnits' | 'serviceLevels' | 'roles';
}[] = [
  { to: '/settings/users', icon: 'users', key: 'users' },
  { to: '/settings/categories', icon: 'categories', key: 'categories' },
  { to: '/settings/work-units', icon: 'categories', key: 'workUnits' },
  { to: '/settings/service-levels', icon: 'report', key: 'serviceLevels' },
  { to: '/settings/roles', icon: 'lock', key: 'roles' },
];
const PLANNED = ['escalation', 'templates', 'routing'] as const;

export function SettingsPage() {
  const { t } = useTranslation();
  return (
    <>
      <PageHeader
        eyebrow={t('pageGroups.administration')}
        title={t('settings.title')}
        description={t('settings.lead')}
      />
      <ul className="grid gap-4 md:grid-cols-2">
        {AVAILABLE.map((section) => (
          <li
            key={section.key}
            className="bg-surface border-line hover:border-brand rounded-[var(--radius-card)] border p-4 transition-colors sm:p-5"
          >
            <h2 className="flex items-center gap-2 text-lg font-bold">
              <Icon name={section.icon} />
              <Link to={section.to}>{t(`settings.${section.key}.title`)}</Link>
            </h2>
            <p className="text-ink-muted mt-1 text-base">{t(`settings.${section.key}.body`)}</p>
          </li>
        ))}
      </ul>
      <SmsStatusCard />

      <h2 className="mt-10 mb-3 text-lg font-bold">{t('settings.plannedTitle')}</h2>
      <ul className="border-rule border-t">
        {PLANNED.map((key) => (
          <li key={key} className="border-rule border-b py-3">
            <p className="font-semibold">{t(`settings.planned.${key}.title`)}</p>
            <p className="text-ink-muted text-base">{t(`settings.planned.${key}.body`)}</p>
          </li>
        ))}
      </ul>
    </>
  );
}
