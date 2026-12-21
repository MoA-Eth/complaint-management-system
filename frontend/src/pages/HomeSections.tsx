import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import { useCategories } from '@/api/complaints';
import { localized } from '@/lib/format';

/** A small two-leaf sprout, used above section titles. */
export function Leaf({ className = '' }: { className?: string }) {
  return (
    <svg aria-hidden viewBox="0 0 32 20" className={className}>
      <path d="M16 18C14 9 8 4 1 4c1 8 7 13 15 14z" fill="#4cb648" />
      <path d="M16 18c2-9 8-14 15-14-1 8-7 13-15 14z" fill="#2f8f3a" />
    </svg>
  );
}

/** A centred section title with a sprout above it and a thin rule on either side. */
export function SectionTitle({ id, children }: { id: string; children: ReactNode }) {
  return (
    <div className="flex items-center gap-6">
      <span aria-hidden className="h-px flex-1 bg-[#cfe0d5]" />
      <h2 id={id} className="heading-l flex flex-col items-center text-center">
        <Leaf className="mb-1 h-5 w-8" />
        {children}
      </h2>
      <span aria-hidden className="h-px flex-1 bg-[#cfe0d5]" />
    </div>
  );
}

/** A speech bubble for a complaint, a shield for a whistleblower tip. */
const KIND_ICONS = {
  complaint: <path d="M5 6h22v15H14l-6 5v-5H5z M10 12h12M10 16h8" />,
  tip: (
    <>
      <path d="M16 3l11 4v8c0 7-5 12-11 15C10 27 5 22 5 15V7z" />
      <path d="M16 10v7M16 21v.5" />
    </>
  ),
};

/**
 * The two ways in: a complaint about a service (ቅሬታ) or a whistleblower tip (ጥቆማ). On the
 * green band of the start page, and on the choice page.
 */
export function KindChoices({ onBrand = false }: { onBrand?: boolean }) {
  const { t } = useTranslation();
  return (
    <ul className="grid gap-4 sm:grid-cols-2">
      {(['complaint', 'tip'] as const).map((kind) => (
        <li key={kind}>
          <Link
            to={`/complaints/new/${kind}`}
            className={`group focus-visible:!bg-focus flex h-full items-start gap-4 rounded-[var(--radius-card)] p-5 no-underline ${
              onBrand
                ? 'hover:bg-surface-muted bg-white shadow-[0_2px_0_var(--color-brand-darker)]'
                : 'border-line hover:border-brand border-2 bg-white'
            }`}
          >
            <svg
              aria-hidden
              viewBox="0 0 32 32"
              className="text-brand mt-1 size-9 shrink-0"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.2"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              {KIND_ICONS[kind]}
            </svg>
            <span>
              <span className="!text-brand-darker block text-xl font-bold group-hover:underline sm:text-2xl">
                {t(`home.${kind}`)}
              </span>
              <span className="text-ink mt-1 block">{t(`home.${kind}Hint`)}</span>
            </span>
          </Link>
        </li>
      ))}
    </ul>
  );
}

const cardClass =
  'border-line rounded-[var(--radius-card)] border bg-white shadow-[0_1px_3px_rgb(0_0_0/0.06)]';

/**
 * The complaint types people can choose on the form, straight from the same list, so a type an
 * administrator adds in Settings shows here too. Hidden while loading or if the list fails.
 */
export function WhatYouCanReport() {
  const { t, i18n } = useTranslation();
  const categories = useCategories('TIP');
  if (!categories.data?.length) return null;
  return (
    <section aria-labelledby="home-what" className="bg-white py-10 sm:py-12">
      <div className="wide-width">
        <SectionTitle id="home-what">{t('home.whatTitle')}</SectionTitle>
        <p className="text-ink-muted mx-auto mt-3 max-w-2xl text-center">{t('home.whatLead')}</p>
        {/* Centred rows, so a part-filled last row has no gap at its end. */}
        <ul className="mt-8 flex flex-wrap justify-center gap-3">
          {categories.data.map((category) => (
            <li
              key={category.id}
              className={`${cardClass} flex w-full items-center gap-3 px-4 py-3 font-semibold sm:w-[calc(50%-0.375rem)] lg:w-[calc(25%-0.5625rem)]`}
            >
              <span
                aria-hidden
                className="text-brand flex size-8 shrink-0 items-center justify-center rounded-full bg-[#e6f2ea]"
              >
                <svg
                  viewBox="0 0 24 24"
                  className="size-4"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="3"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                >
                  <path d="M5 12l5 5 9-10" />
                </svg>
              </span>
              {localized(category.name, i18n.language)}
            </li>
          ))}
        </ul>
        <p className="mt-6 text-center">
          <Link to="/complaints/new/tip" className="font-semibold">
            {t('home.whatAction')}
          </Link>
        </p>
      </div>
    </section>
  );
}
