import type { ReactNode } from 'react';

export interface SummaryRow {
  key: string;
  label: string;
  value: ReactNode;
}

/** Label and value pairs, stacked on phones and side by side on wider screens. */
export function SummaryList({ rows }: { rows: SummaryRow[] }) {
  return (
    <dl className="border-rule mb-8 border-t">
      {rows.map((row) => (
        <div
          key={row.key}
          className="border-rule border-b py-2 sm:grid sm:grid-cols-[minmax(0,1fr)_minmax(0,2fr)] sm:gap-5"
        >
          <dt className="text-xs font-bold text-ink-muted sm:text-sm">{row.label}</dt>
          <dd className="mt-1 text-sm sm:mt-0">{row.value}</dd>
        </div>
      ))}
    </dl>
  );
}
