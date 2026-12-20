import { useTranslation } from 'react-i18next';
import { Link, Outlet } from 'react-router';
import { Icon, type IconName } from '@/components/staff/Icon';
import { FarmlandScene } from '@/components/ui/FarmlandScene';

const POINTS: { icon: IconName; key: 'reports' | 'confidential' | 'audit' }[] = [
  { icon: 'report', key: 'reports' },
  { icon: 'shieldCheck', key: 'confidential' },
  { icon: 'audit', key: 'audit' },
];

function BrandStripe() {
  return (
    <div aria-hidden className="flex h-1.5">
      <span className="bg-logo-yellow flex-1" />
      <span className="bg-logo-green flex-1" />
      <span className="bg-logo-blue flex-1" />
    </div>
  );
}

/** Scales of justice in a shield, with a leaf: the same mark as the public start page. */
function JusticeMark() {
  return (
    <svg aria-hidden viewBox="0 0 96 112" className="h-24 w-20 shrink-0">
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
      <path d="M70 108c-2-16 8-26 24-26 0 16-8 26-24 26z" fill="#4cb648" />
    </svg>
  );
}

/** A seedling in soil, drawn at the foot of the green band. */
function Seedling({ className = '' }: { className?: string }) {
  return (
    <svg aria-hidden viewBox="0 0 160 140" className={className}>
      <ellipse cx="80" cy="128" rx="70" ry="12" fill="#4a3b2a" />
      <path d="M80 126V70" stroke="#3f9a2a" strokeWidth="5" strokeLinecap="round" />
      <path d="M80 82C70 52 44 40 14 44c6 30 34 44 66 38z" fill="#7cc243" />
      <path d="M80 72c8-30 34-46 66-44-4 32-32 50-66 44z" fill="#a6dc6a" />
      <path
        d="M80 82C62 66 40 54 20 48M80 72c18-18 40-32 62-40"
        stroke="#2e7d1f"
        strokeWidth="2"
        fill="none"
      />
    </svg>
  );
}

/**
 * Sign-in, forgotten password and first password: one green band filling the screen, with no
 * header or footer to keep the page calm. Wide screens put a short description of the workspace
 * beside the form; phones show only the service name above the form.
 */
export function StaffAuthLayout() {
  const { t } = useTranslation();
  return (
    <div className="auth-theme bg-surface flex min-h-screen flex-col text-base">
      <a
        href="#main-content"
        className="focus:bg-focus focus:text-ink sr-only focus:not-sr-only focus:block focus:p-3"
      >
        {t('common.skipToContent')}
      </a>
      <BrandStripe />

      <div className="bg-brand relative isolate flex flex-1 items-center overflow-hidden">
        {/* The landscape fades in from the right behind the description. */}
        <div aria-hidden className="absolute inset-0 -z-10 hidden lg:block">
          <FarmlandScene className="absolute inset-y-0 right-0 h-full w-[70%]" />
          <div className="from-brand via-brand/50 absolute inset-0 bg-gradient-to-r from-30% via-45% to-transparent to-65%" />
          <Seedling className="absolute right-[30rem] bottom-0 h-40 w-44 xl:right-[34rem]" />
        </div>

        <div className="wide-width grid w-full items-center gap-6 py-8 sm:py-12 lg:grid-cols-[1fr_28rem] lg:gap-10 xl:grid-cols-[1fr_30rem]">
          <section aria-labelledby="auth-about" className="hidden text-white lg:block">
            <div className="flex items-center gap-6">
              <JusticeMark />
              <span aria-hidden className="h-20 w-px bg-white/50" />
              <p className="text-2xl leading-tight font-bold">
                {t('common.ministry')}
                <br />
                {t('staffAuth.brandTitle')}{' '}
                <span className="text-logo-yellow">{t('staffAuth.brandStaff')}</span>
              </p>
            </div>
            <h2 id="auth-about" className="mt-10 max-w-xl text-3xl leading-tight font-bold">
              {t('staffAuth.headline')}
            </h2>
            <p className="mt-3 max-w-xl text-lg text-white/90">{t('staffAuth.lead')}</p>
            <ul className="mt-8 max-w-xl space-y-5">
              {POINTS.map((point) => (
                <li key={point.key} className="flex items-start gap-4">
                  <span className="inline-flex size-12 shrink-0 items-center justify-center rounded-full border-2 border-white/70 bg-white/10">
                    <Icon name={point.icon} className="size-6" />
                  </span>
                  <span>
                    <span className="block text-lg font-semibold">
                      {t(`staffAuth.points.${point.key}.title`)}
                    </span>
                    <span className="block text-white/90">
                      {t(`staffAuth.points.${point.key}.body`)}
                    </span>
                  </span>
                </li>
              ))}
            </ul>
          </section>

          {/* Phones: the description is left out, so name the service above the form. */}
          <Link
            to="/"
            className="flex items-center gap-3 justify-self-center !text-white no-underline lg:hidden"
          >
            <img src="/moa-logo.png" alt="" width={44} height={44} className="size-11" />
            <span className="leading-tight">
              <span className="block text-sm">{t('common.ministry')}</span>
              <span className="block text-lg font-bold">
                {t('staffAuth.brandTitle')}{' '}
                <span className="text-logo-yellow">{t('staffAuth.brandStaff')}</span>
              </span>
            </span>
          </Link>

          <main
            id="main-content"
            tabIndex={-1}
            className="bg-surface mx-auto w-full max-w-[30rem] rounded-2xl p-6 shadow-[0_12px_40px_rgb(0_0_0/0.18)] outline-none sm:p-8"
          >
            <Outlet />
          </main>
        </div>
      </div>
    </div>
  );
}
