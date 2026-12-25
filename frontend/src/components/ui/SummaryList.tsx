import type { ReactNode } from 'react';

export interface SummaryRow {
  key: string;
  label: string;
  value: ReactNode;
}

/**
 * Label and value pairs, side by side on wider screens. On phones they stack, or with `inline`
 * stay side by side in a tighter row (the staff case page, where most answers are short).
 */
export function SummaryList({ rows, inline = false }: { rows: SummaryRow[]; inline?: boolean }) {
  return (
    <dl className={`border-rule border-t ${inline ? 'mb-6 sm:mb-8' : 'mb-8'}`}>
      {rows.map((row) => (
        <div
          key={row.key}
          className={`border-rule border-b sm:grid sm:grid-cols-[minmax(0,1fr)_minmax(0,2fr)] sm:gap-6 sm:py-3 ${
            inline ? 'grid grid-cols-[minmax(0,2fr)_minmax(0,3fr)] gap-3 py-2.5' : 'py-3'
          }`}
        >
          <dt className={inline ? 'text-sm font-bold sm:text-base' : 'font-bold'}>{row.label}</dt>
          <dd className={inline ? 'min-w-0 break-words' : 'mt-1 sm:mt-0'}>{row.value}</dd>
        </div>
      ))}
    </dl>
  );
}
