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
  'inline-flex min-h-12 items-center justify-center gap-2.5 rounded-lg px-6 text-[1rem] ' +
  'font-semibold !no-underline transition-colors focus-visible:!bg-focus focus-visible:!text-ink ' +
  'focus-visible:outline-none sm:min-h-[3.25rem]';

const TRUST = [
  {
    key: 'trustAnonymous',
    icon: (
      <>
        <path d="M12 3l7 3v5.5c0 4.4-3 7.9-7 9.5-4-1.6-7-5.1-7-9.5V6z" />
        <circle cx="12" cy="10.5" r="2" />
        <path d="M12 12.5v3" />
      </>
    ),
  },
  {
    key: 'trustSecure',
    icon: (
      <>
        <rect x="5" y="10.5" width="14" height="10" rx="2" />
        <path d="M8.5 10.5V8a3.5 3.5 0 017 0v2.5" />
      </>
    ),
  },
  {
    key: 'trustSms',
    icon: (
      <path d="M5 4h3.5l1.8 4.5-2.3 1.4a11 11 0 005.1 5.1l1.4-2.3L19 14.5V18a2 2 0 01-2 2A15 15 0 013 6a2 2 0 012-2z" />
    ),
  },
] as const;

const STEPS = [
  {
    key: 'step1',
    icon: (
      <>
        <path d="M14 3H6v18h6M14 3l4 4v4M14 3v4h4M9 11h5M9 15h3" />
        <path d="M19.5 13.5l1.5 1.5-5 5H14.5V18.5z" />
      </>
    ),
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
 * The front door. The green band says what this is, offers the tip-off form, and holds the quick
 * anonymous tip-off; checking a report sits just under it, then How it works.
 */
export function HomePage() {
  const { t } = useTranslation();
  return (
    <div className="bg-page flex flex-1 flex-col text-base">
      <div className="grid grid-cols-[1rem_minmax(0,1fr)_1rem] sm:grid-cols-[2.5rem_minmax(0,1fr)_2.5rem] lg:grid-cols-[minmax(2.5rem,1fr)_minmax(0,39rem)_6rem_minmax(0,26rem)_minmax(2.5rem,1fr)] min-[100rem]:grid-cols-[minmax(2.5rem,1fr)_minmax(0,49rem)_8rem_minmax(0,28rem)_minmax(2.5rem,1fr)]">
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
          className="relative col-start-2 row-start-1 py-8 text-white sm:py-10 lg:self-center lg:py-10 lg:pr-4"
        >
          <p className="inline-flex items-center gap-2 rounded-full border border-white/25 bg-white/10 px-3.5 py-1.5 text-[0.875rem] font-medium text-white">
            <LineIcon className="size-4" strokeWidth={2.2}>
              <path d="M12 3l7 3v5.5c0 4.4-3 7.9-7 9.5-4-1.6-7-5.1-7-9.5V6z" />
              <path d="M9 12l2 2 4-4" />
            </LineIcon>
            {t('home.badge')}
          </p>
          <h1
            id="home-title"
            className="mt-4 text-[2rem] leading-[1.1] font-bold tracking-tight text-balance text-white sm:text-[2.75rem] lg:text-[3.25rem]"
          >
            {t('home.titleStart')} <span className="text-logo-yellow">{t('home.titleEnd')}</span>
          </h1>
          <p className="mt-4 max-w-xl text-[1rem] leading-relaxed text-white/95 sm:text-[1.0625rem]">
            {t('home.lead')}
          </p>
          <div className="mt-6 flex flex-col gap-3 sm:flex-row sm:flex-wrap">
            <Link
              to="/complaints/new/tip"
              className={`${heroButton} bg-logo-yellow !text-brand-darker shadow-[0_6px_18px_rgba(0,0,0,0.18)] hover:brightness-95`}
            >
              <svg aria-hidden viewBox="0 0 24 24" className="size-5 shrink-0" fill="currentColor">
                <path d="M9 18h6v1.5H9zm1 2.5h4V22h-4zM12 2a7 7 0 00-4.1 12.7c.7.5 1.1 1.3 1.1 2.3h6c0-1 .4-1.8 1.1-2.3A7 7 0 0012 2z" />
              </svg>
              {t('home.submitComplaint')}
              <LineIcon className="size-5" strokeWidth={2.4}>
                {CHEVRON}
              </LineIcon>
            </Link>
            <Link
              to="/complaints/track"
              className={`${heroButton} border-2 border-white !text-white hover:bg-white/10`}
            >
              <LineIcon className="size-5" strokeWidth={2.4}>
                <circle cx="10.5" cy="10.5" r="6.5" />
                <path d="M15.5 15.5L21 21" />
              </LineIcon>
              {t('home.checkMyTip')}
            </Link>
          </div>
          <ul className="mt-7 grid gap-4 sm:grid-cols-3 sm:gap-0">
            {TRUST.map((item, index) => (
              <li
                key={item.key}
                className={`flex items-center gap-3 ${index > 0 ? 'sm:border-l sm:border-white/30 sm:pl-4' : ''} sm:pr-4`}
              >
                <span className="text-brand inline-flex size-11 shrink-0 items-center justify-center rounded-full bg-white/90">
                  <LineIcon className="size-5" strokeWidth={2.2}>
                    {item.icon}
                  </LineIcon>
                </span>
                <span className="min-w-0 leading-snug">
                  <span className="block text-[0.9375rem] font-bold">{t(`home.${item.key}`)}</span>
                  <span className="block text-[0.8125rem] text-white/90">
                    {t(`home.${item.key}Body`)}
                    {item.key === 'trustSms' && (
                      <>
                        {' '}
                        <span className="text-logo-yellow text-[1rem] font-bold">6031</span>
                      </>
                    )}
                  </span>
                </span>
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
        className="border-line-soft bg-surface mt-6 flex-1 border-t py-8 sm:mt-8 sm:py-10"
      >
        <div className="wide-width">
          <div className="flex items-center gap-4 sm:gap-5">
            <span aria-hidden className="bg-brand/40 hidden h-px flex-1 sm:block" />
            <h2
              id="home-how"
              className="text-brand-darker text-[1.25rem] leading-tight font-bold sm:text-[1.375rem]"
            >
              {t('home.howTitle')}
            </h2>
            <span aria-hidden className="bg-brand/40 hidden h-px flex-1 sm:block" />
          </div>
          <ol className="mt-5 flex flex-col gap-5 lg:flex-row lg:items-center lg:justify-between lg:gap-4">
            {STEPS.map((step, index) => (
              <li key={step.key} className="flex items-center gap-4 lg:flex-1">
                <span
                  aria-hidden
                  className="text-brand-dark bg-brand/10 inline-flex size-[4.5rem] shrink-0 items-center justify-center rounded-full"
                >
                  <LineIcon className="size-9" strokeWidth={1.7}>
                    {step.icon}
                  </LineIcon>
                </span>
                <span className="min-w-0">
                  <span className="text-brand-darker flex items-center gap-2.5 text-[1.125rem] leading-snug font-bold">
                    <span className="bg-brand inline-flex size-7 shrink-0 items-center justify-center rounded-full text-[0.875rem] text-white">
                      {index + 1}
                    </span>
                    {t(`home.${step.key}Title`)}
                  </span>
                  <span className="text-ink-muted mt-1 block max-w-[17rem] text-[0.9375rem] leading-snug">
                    {t(`home.${step.key}Body`)}
                  </span>
                </span>
                {index < STEPS.length - 1 && (
                  <LineIcon
                    className="text-brand-dark mx-auto hidden size-6 lg:block"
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
