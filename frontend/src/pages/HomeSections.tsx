import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';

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

/** The Amharic names people know, shown on the cards when the page is in another language. */
const KIND_WORDS = { complaint: 'ቅሬታ', tip: 'ጥቆማ' };

/**
 * The two ways in: a complaint about a service (ቅሬታ) or a whistleblower tip (ጥቆማ). On the
 * green band of the start page, and on the choice page.
 */
export function KindChoices({ onBrand = false }: { onBrand?: boolean }) {
  const { t, i18n } = useTranslation();
  const showWord = !i18n.language.startsWith('am');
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
              {showWord && (
                <span lang="am" className="text-brand block text-sm font-bold">
                  {KIND_WORDS[kind]}
                </span>
              )}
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
