import { useTranslation } from 'react-i18next';
import { Outlet } from 'react-router';
import { Icon, type IconName } from '@/components/staff/Icon';

const POINTS: { icon: IconName; key: 'reports' | 'confidential' | 'audit' }[] = [
  { icon: 'inbox', key: 'reports' },
  { icon: 'lock', key: 'confidential' },
  { icon: 'audit', key: 'audit' },
];

function BrandStripe() {
  return (
    <div aria-hidden className="flex h-1">
      <span className="bg-logo-yellow flex-1" />
      <span className="bg-logo-green flex-1" />
      <span className="bg-logo-blue flex-1" />
    </div>
  );
}

/**
 * Sign-in and first-password pages. Wide screens: a MoA green panel about the workspace beside the
 * form. Phones: the panel shrinks to a header with the service name.
 */
export function StaffAuthLayout() {
  const { t } = useTranslation();
  return (
    <div className="bg-surface flex min-h-screen flex-col text-base lg:flex-row">
      <a
        href="#main-content"
        className="focus:bg-surface focus:text-ink sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-50 focus:rounded-[3px] focus:p-3"
      >
        {t('common.skipToContent')}
      </a>

      <aside className="bg-panel relative flex flex-col overflow-hidden text-white lg:sticky lg:top-0 lg:h-screen lg:w-[44%] lg:max-w-[40rem]">
        <BrandStripe />
        {/* Soft rings behind the text, drawn in CSS only. */}
        <div
          aria-hidden
          className="pointer-events-none absolute -right-40 -bottom-40 hidden size-[34rem] rounded-full border-[3.5rem] border-white/[0.03] lg:block"
        />
        <div
          aria-hidden
          className="pointer-events-none absolute -right-16 -bottom-16 hidden size-80 rounded-full border-[2.5rem] border-white/[0.04] lg:block"
        />

        <div className="relative flex flex-1 flex-col px-5 py-4 sm:px-8 lg:px-12 lg:py-10">
          <div className="flex items-center gap-3">
            <img src="/moa-logo.png" alt="" width={44} height={44} className="size-10 lg:size-11" />
            <span className="leading-tight">
              <span className="text-panel-text block text-sm">{t('common.ministry')}</span>
              <span className="block text-lg font-bold">
                {t('common.serviceName')}: {t('staffNav.workspace')}
              </span>
            </span>
          </div>

          <div className="mt-auto hidden max-w-md py-12 lg:block">
            <p className="text-3xl leading-tight font-bold">{t('staffAuth.headline')}</p>
            <p className="text-panel-text mt-4 text-lg">{t('staffAuth.lead')}</p>
            <ul className="mt-10 space-y-5">
              {POINTS.map((point) => (
                <li key={point.key} className="flex items-start gap-4">
                  <span className="bg-panel-raised inline-flex size-10 shrink-0 items-center justify-center rounded-[5px]">
                    <Icon name={point.icon} className="size-5" />
                  </span>
                  <span>
                    <span className="block font-semibold">
                      {t(`staffAuth.points.${point.key}.title`)}
                    </span>
                    <span className="text-panel-text block text-sm">
                      {t(`staffAuth.points.${point.key}.body`)}
                    </span>
                  </span>
                </li>
              ))}
            </ul>
          </div>

          <p className="text-panel-muted mt-auto hidden text-xs lg:block">
            {t('staffAuth.country')}
          </p>
        </div>
      </aside>

      <main
        id="main-content"
        tabIndex={-1}
        className="flex flex-1 items-start justify-center px-5 py-10 outline-none sm:px-8 sm:py-16 lg:items-center"
      >
        <div className="w-full max-w-[26rem]">
          <Outlet />
        </div>
      </main>
    </div>
  );
}
