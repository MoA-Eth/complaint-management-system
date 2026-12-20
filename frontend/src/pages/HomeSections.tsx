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

const cardClass =
  'border-line rounded-[var(--radius-card)] border bg-white shadow-[0_1px_3px_rgb(0_0_0/0.06)]';

/**
 * The complaint types people can choose on the form, straight from the same list, so a type an
 * administrator adds in Settings shows here too. Hidden while loading or if the list fails.
 */
export function WhatYouCanReport() {
  const { t, i18n } = useTranslation();
  const categories = useCategories();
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
          <Link to="/complaints/new" className="font-semibold">
            {t('home.whatAction')}
          </Link>
        </p>
      </div>
    </section>
  );
}
