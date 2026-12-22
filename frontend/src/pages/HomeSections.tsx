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
            className={`group focus-visible:!bg-focus flex h-full items-start gap-4 rounded-[var(--radius-card)] border bg-white p-5 no-underline transition-[border-color,box-shadow,transform] ${
              onBrand
                ? 'hover:border-logo-yellow border-transparent shadow-[0_10px_30px_rgba(0,0,0,0.25)] hover:-translate-y-0.5'
                : 'border-line hover:border-brand'
            }`}
          >
            <span
              aria-hidden
              className="bg-brand/10 text-brand inline-flex size-11 shrink-0 items-center justify-center rounded-[var(--radius-control)]"
            >
              <svg
                viewBox="0 0 32 32"
                className="size-6"
                fill="none"
                stroke="currentColor"
                strokeWidth="2.2"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                {KIND_ICONS[kind]}
              </svg>
            </span>
            <span className="min-w-0 flex-1">
              <span className="flex flex-wrap items-baseline gap-x-2">
                <span className="text-ink text-lg font-semibold">{t(`home.${kind}`)}</span>
                {showWord && (
                  <span lang="am" className="text-ink-muted text-sm">
                    {KIND_WORDS[kind]}
                  </span>
                )}
              </span>
              <span className="text-ink-muted mt-1 block text-[0.9375rem] leading-relaxed">
                {t(`home.${kind}Hint`)}
              </span>
            </span>
            <svg
              aria-hidden
              viewBox="0 0 24 24"
              className="text-ink-muted group-hover:text-brand mt-1 size-5 shrink-0 transition-transform group-hover:translate-x-0.5"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <path d="M5 12h14M13 6l6 6-6 6" />
            </svg>
          </Link>
        </li>
      ))}
    </ul>
  );
}
