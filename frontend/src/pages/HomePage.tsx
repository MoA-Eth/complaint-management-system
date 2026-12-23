import { type FormEvent, type ReactNode, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useNavigate } from 'react-router';
import { Button } from '@/components/ui/Button';
import { inputClass } from '@/components/ui/fieldStyles';
import { publicCard } from '@/components/ui/PublicPage';
import { QuickTip } from '@/features/complaints/QuickTip';

function LineIcon({
  children,
  className = 'size-5',
  strokeWidth = 2,
}: {
  children: ReactNode;
  className?: string;
  strokeWidth?: number;
}) {
  return (
    <svg
      aria-hidden
      viewBox="0 0 24 24"
      className={`${className} shrink-0`}
      fill="none"
      stroke="currentColor"
      strokeWidth={strokeWidth}
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      {children}
    </svg>
  );
}

const CHEVRON = <path d="M9 6l6 6-6 6" />;

/** Crop rows running to the hills under a pale sky: drawn, so no photo has to be licensed. */
function FieldsLandscape() {
  // Rows fan out from one vanishing point, alternating dark and light green.
  const rows = Array.from({ length: 46 }, (_, i) => i * 46 - 420);
  return (
    <svg
      aria-hidden
      viewBox="0 0 1000 480"
      preserveAspectRatio="xMidYMid slice"
      className="absolute inset-0 h-full w-full"
    >
      <defs>
        <linearGradient id="sky" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#bcdcec" />
          <stop offset="1" stopColor="#eef5e6" />
        </linearGradient>
        <linearGradient id="field" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#5e9c3f" />
          <stop offset="1" stopColor="#3f8a2c" />
        </linearGradient>
        <clipPath id="fieldClip">
          <rect x="0" y="232" width="1000" height="248" />
        </clipPath>
      </defs>
      <rect width="1000" height="480" fill="url(#sky)" />
      <path
        d="M0 205 C120 150 210 120 330 150 S520 90 640 125 S860 110 1000 150 V260 H0z"
        fill="#9dbcaa"
      />
      <path
        d="M0 228 C150 190 260 200 380 212 S600 180 740 205 S900 196 1000 210 V260 H0z"
        fill="#6f9e5e"
      />
      <g fill="#356f2e">
        {Array.from({ length: 34 }, (_, i) => (
          <circle key={i} cx={i * 31 + 8} cy={229 + ((i * 7) % 7)} r={6 + ((i * 5) % 6)} />
        ))}
      </g>
      <rect y="232" width="1000" height="248" fill="url(#field)" />
      <g clipPath="url(#fieldClip)">
        {rows.map((x, i) => (
          <path
            key={x}
            d={`M560 210 L${x} 480`}
            stroke={i % 2 ? '#8fd162' : '#2d6e22'}
            strokeWidth={i % 2 ? 9 : 14}
            opacity={i % 2 ? 0.55 : 0.6}
          />
        ))}
      </g>
    </svg>
  );
}

/** Broad leaves curling in from the left edge of the green band. */
function Leaves() {
  return (
    <svg
      aria-hidden
      viewBox="0 0 200 400"
      className="absolute top-0 left-0 hidden h-full w-auto opacity-40 min-[1560px]:block"
    >
      <path d="M-30 60 C60 40 150 90 175 160 C110 170 30 140 -30 60z" fill="#4caf3f" />
      <path d="M-30 60 C40 90 110 130 175 160" stroke="#2f7d2a" strokeWidth="2" fill="none" />
      <path d="M-40 230 C40 180 130 200 165 250 C100 285 10 280 -40 230z" fill="#3e9d36" />
      <path d="M-40 230 C40 235 110 245 165 250" stroke="#276d24" strokeWidth="2" fill="none" />
      <path d="M-50 340 C20 300 100 320 130 370 C60 400 -10 390 -50 340z" fill="#5bbd4a" />
      <path d="M-50 340 C10 352 70 362 130 370" stroke="#2f7d2a" strokeWidth="2" fill="none" />
    </svg>
  );
}

/**
 * Check a report from the start page. The code goes to the status page in memory only (router
 * state), never in the address, where it would stay in the browser history.
 */
function CheckStatus() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const [code, setCode] = useState('');
  const onSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    void navigate('/complaints/track', { state: { trackingCode: code.trim() } });
  };
  return (
    <section
      aria-labelledby="home-check"
      className={`${publicCard} flex flex-col gap-4 p-5 lg:flex-row lg:items-center lg:gap-6 lg:px-7 lg:py-5`}
    >
      <div className="flex min-w-0 items-center gap-4 lg:gap-6">
        <span className="bg-brand inline-flex size-12 shrink-0 items-center justify-center rounded-full text-white lg:size-14">
          <LineIcon className="size-6 lg:size-7" strokeWidth={2.4}>
            <circle cx="10.5" cy="10.5" r="6.5" />
            <path d="M15.5 15.5L21 21" />
          </LineIcon>
        </span>
        <span aria-hidden className="bg-brand/40 hidden h-12 w-px lg:block" />
        <div className="min-w-0">
          <h2
            id="home-check"
            className="text-brand-darker text-[1.125rem] leading-tight font-bold sm:text-[1.25rem]"
          >
            {t('home.track')}
          </h2>
          <p className="text-ink-muted mt-1 text-[0.875rem] sm:text-[0.9375rem]">
            {t('home.trackBody')}
          </p>
        </div>
      </div>
      <form
        onSubmit={onSubmit}
        className="flex flex-col gap-2.5 sm:flex-row lg:ml-auto lg:w-[32rem] lg:shrink-0"
      >
        <label className="min-w-0 flex-1">
          <span className="sr-only">{t('home.trackLabel')}</span>
          <input
            value={code}
            onChange={(event) => setCode(event.target.value)}
            placeholder={t('home.trackLabel')}
            autoComplete="off"
            autoCapitalize="characters"
            spellCheck={false}
            className={`${inputClass(false)} min-h-12 bg-white text-[1.0625rem] tracking-[0.08em] uppercase placeholder:tracking-normal placeholder:normal-case`}
          />
        </label>
        <Button type="submit" className="min-h-12 w-full sm:w-auto sm:!px-6">
          {t('header.track')}
        </Button>
      </form>
    </section>
  );
}

const heroButton =
  'inline-flex min-h-12 items-center justify-center gap-2.5 rounded-full px-6 text-[1rem] ' +
  'font-semibold !no-underline transition-colors focus-visible:!bg-focus focus-visible:!text-ink ' +
  'focus-visible:outline-none sm:min-h-14 sm:px-7';

const STEPS = [
  {
    key: 'step1',
    icon: <path d="M6 3h9l4 4v14H6zM14 3v5h5M9 12h7M9 16h7" />,
  },
  {
    key: 'step2',
    icon: (
      <>
        <circle cx="10" cy="10" r="6" />
        <path d="M14.5 14.5L21 21" />
      </>
    ),
  },
  {
    key: 'step3',
    icon: (
      <>
        <circle cx="12" cy="12" r="9" />
        <path d="M8 12.5l2.7 2.7L16.5 9.5" />
      </>
    ),
  },
] as const;

/**
 * The front door. The green band says what this is, offers the two ways in, and holds the quick
 * anonymous tip-off; checking a report sits just under it, then How it works.
 */
export function HomePage() {
  const { t } = useTranslation();
  return (
    <div className="bg-page flex flex-1 flex-col text-base">
      <div className="grid grid-cols-[1rem_minmax(0,1fr)_1rem] sm:grid-cols-[2.5rem_minmax(0,1fr)_2.5rem] lg:grid-cols-[minmax(2.5rem,1fr)_minmax(0,43rem)_2rem_minmax(0,26rem)_minmax(2.5rem,1fr)] min-[100rem]:grid-cols-[minmax(2.5rem,1fr)_minmax(0,54rem)_3rem_minmax(0,28rem)_minmax(2.5rem,1fr)]">
        {/* The green band, edge to edge: behind the heading and the quick tip-off. */}
        <div
          aria-hidden
          className="bg-brand relative col-span-full row-[1/3] overflow-hidden lg:row-[1/2]"
        >
          <FieldsLandscape />
          <div className="absolute inset-0 bg-[linear-gradient(90deg,#00703c_0%,rgba(0,112,60,0.92)_45%,rgba(0,112,60,0.8)_100%)] lg:bg-[linear-gradient(90deg,#00703c_0%,#00703c_28%,rgba(0,112,60,0.8)_46%,rgba(0,112,60,0.25)_68%,rgba(0,112,60,0)_85%)]" />
          <Leaves />
        </div>

        <section
          aria-labelledby="home-title"
          className="relative col-start-2 row-start-1 py-10 text-white sm:py-14 lg:self-center lg:py-14 lg:pr-4"
        >
          <h1
            id="home-title"
            className="text-[2rem] leading-[1.08] font-bold tracking-[-0.02em] text-balance text-white sm:text-[2.625rem] lg:text-[3.25rem]"
          >
            {t('home.titleStart')} <span className="text-logo-yellow">{t('home.titleEnd')}</span>
          </h1>
          <p className="mt-4 max-w-xl text-[1.0625rem] leading-relaxed text-white/95 sm:text-[1.25rem]">
            {t('home.lead')}
          </p>
          <div className="mt-8 flex flex-col gap-3 sm:flex-row sm:flex-wrap">
            <Link
              to="/complaints/new/complaint"
              className={`${heroButton} !text-brand bg-white shadow-[0_6px_18px_rgba(0,0,0,0.15)] hover:bg-[#eaf4ee]`}
            >
              <svg aria-hidden viewBox="0 0 24 24" className="size-6 shrink-0" fill="currentColor">
                <path d="M4 4h16a1 1 0 011 1v11a1 1 0 01-1 1H9l-5 4v-4H4a1 1 0 01-1-1V5a1 1 0 011-1zm3 5v1.6h10V9zm0 3.4V14h7v-1.6z" />
              </svg>
              {t('home.submitComplaint')}
              <LineIcon className="size-5" strokeWidth={2.4}>
                {CHEVRON}
              </LineIcon>
            </Link>
            <Link
              to="/complaints/new/tip"
              className={`${heroButton} border-2 border-white/90 !text-white hover:bg-white/10`}
            >
              <LineIcon className="size-6" strokeWidth={1.9}>
                <path d="M9 18h6M10 21h4M12 3a6 6 0 00-3.5 10.9c.6.5 1 1.2 1 2.1h5c0-.9.4-1.6 1-2.1A6 6 0 0012 3z" />
              </LineIcon>
              {t('home.submitTip')}
              <LineIcon className="size-5" strokeWidth={2.4}>
                {CHEVRON}
              </LineIcon>
            </Link>
          </div>
          <ul className="mt-7 flex flex-wrap gap-x-6 gap-y-2 text-[0.9375rem] text-white/90">
            {(['trustAnonymous', 'trustTrack', 'trustSms'] as const).map((key) => (
              <li key={key} className="flex items-center gap-2">
                <LineIcon className="text-logo-yellow size-4" strokeWidth={3}>
                  <path d="M5 12.5l4.5 4.5L19 7.5" />
                </LineIcon>
                {t(`home.${key}`)}
              </li>
            ))}
          </ul>
        </section>

        <div className="relative col-start-2 row-start-2 pb-8 lg:col-start-4 lg:row-start-1 lg:py-6">
          <QuickTip />
        </div>

        <div className="col-start-2 row-start-3 pt-6 lg:col-[2/5] lg:row-start-2 lg:pt-5">
          <CheckStatus />
        </div>
      </div>

      <section
        aria-labelledby="home-how"
        className="border-line-soft bg-surface mt-8 flex-1 border-t py-10 sm:py-12"
      >
        <div className="wide-width">
          <div className="flex items-center gap-5">
            <span aria-hidden className="bg-brand/40 hidden h-px flex-1 sm:block" />
            <h2
              id="home-how"
              className="text-brand-darker text-[1.5rem] leading-tight font-bold tracking-tight sm:text-[1.75rem]"
            >
              {t('home.howTitle')}
            </h2>
            <span aria-hidden className="bg-brand/40 hidden h-px flex-1 sm:block" />
          </div>
          <ol className="mt-5 flex flex-col gap-5 lg:flex-row lg:items-center lg:justify-between lg:gap-4">
            {STEPS.map((step, index) => (
              <li key={step.key} className="flex items-center gap-3 lg:gap-4">
                <span
                  aria-hidden
                  className="text-brand-dark bg-brand/10 inline-flex size-12 shrink-0 items-center justify-center rounded-full text-[1.375rem] font-bold"
                >
                  {index + 1}
                </span>
                <LineIcon className="text-brand-dark size-10" strokeWidth={1.6}>
                  {step.icon}
                </LineIcon>
                <span className="min-w-0">
                  <span className="text-brand-darker block text-[1.0625rem] leading-snug font-bold xl:whitespace-nowrap">
                    {t(`home.${step.key}Title`)}
                  </span>
                  <span className="text-ink-muted block text-[0.875rem]">
                    {t(`home.${step.key}Body`)}
                  </span>
                </span>
                {index < STEPS.length - 1 && (
                  <LineIcon
                    className="text-brand-dark ml-3 hidden size-6 lg:block"
                    strokeWidth={2.2}
                  >
                    {CHEVRON}
                  </LineIcon>
                )}
              </li>
            ))}
          </ol>
        </div>
      </section>
    </div>
  );
}
