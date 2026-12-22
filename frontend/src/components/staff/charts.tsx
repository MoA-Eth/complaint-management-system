import { useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import { formatCompact, formatLongDate, formatNumber, formatShortDate } from '@/lib/format';

/*
 * Dashboard figures. One series each, so one colour: the brand green, which passes the
 * contrast check on white (dataviz validator). Text always uses the text inks, never the green.
 */

export function StatTile({
  label,
  value,
  note,
  display,
  tone,
}: {
  label: string;
  value: number;
  note?: string;
  /** Red figure, for counts that need action (overdue). */
  tone?: 'danger';
  /** Shown instead of the formatted value, e.g. a unit or "Not yet". */
  display?: string;
}) {
  const { i18n } = useTranslation();
  return (
    <div className="border-line-soft bg-surface rounded-[var(--radius-card)] border px-4 py-3">
      <p className="text-ink-muted text-sm font-semibold">{label}</p>
      <p
        className={`mt-1 text-3xl leading-tight font-semibold ${tone === 'danger' && value > 0 ? 'text-error' : ''}`}
      >
        {display ?? formatCompact(value, i18n.language)}
      </p>
      {note && <p className="text-ink-muted mt-1 text-sm">{note}</p>}
    </div>
  );
}

/** The one number the dashboard leads with. */
export function HeroFigure({
  label,
  value,
  children,
}: {
  label: string;
  value: number;
  children?: ReactNode;
}) {
  const { i18n } = useTranslation();
  return (
    <div className="border-line-soft bg-surface !border-l-brand rounded-[var(--radius-card)] border border-l-4 px-5 py-4">
      <p className="text-base font-semibold">{label}</p>
      <p className="mt-1 text-6xl leading-none font-semibold">
        {formatCompact(value, i18n.language)}
      </p>
      {children && <div className="text-ink-muted mt-3 text-base">{children}</div>}
    </div>
  );
}

/** Round the axis up to 1, 2 or 5 times a power of ten. */
export function niceMax(value: number): number {
  if (value <= 4) return 4;
  const power = 10 ** Math.floor(Math.log10(value));
  for (const step of [1, 2, 2.5, 5, 10]) {
    if (step * power >= value) return step * power;
  }
  return 10 * power;
}

/**
 * Columns per day, newest on the right. Hover (or keyboard focus on the chart) shows the exact
 * count; the busiest day and today are labelled; the same numbers are in the table below it.
 */
export function DailyColumns({
  title,
  data,
}: {
  title: string;
  data: { date: string; count: number }[];
}) {
  const { t, i18n } = useTranslation();
  const [active, setActive] = useState<number | null>(null);
  const max = niceMax(Math.max(0, ...data.map((d) => d.count)));
  const ticks = [0, max / 2, max];
  const peak = data.reduce((best, d, i) => (d.count > (data[best]?.count ?? -1) ? i : best), 0);
  const labelled = new Set([data.length - 1, ...(data[peak]?.count ? [peak] : [])]);
  const total = data.reduce((sum, d) => sum + d.count, 0);

  return (
    <figure className="bg-surface border-rule border p-4 sm:p-5">
      <figcaption className="mb-4">
        <h2 className="text-lg font-bold">{title}</h2>
        <p className="text-ink-muted text-sm">
          {t('dashboard.trendSummary', { count: total, days: data.length })}
        </p>
      </figcaption>

      {/* Screen readers get the summary and the table; the drawing itself is visual only. */}
      <p className="sr-only">{t('dashboard.trendAria', { count: total, days: data.length })}</p>
      <div aria-hidden className="relative flex h-48 pl-8" onMouseLeave={() => setActive(null)}>
        {/* Gridlines and y-axis: hairline, recessive */}
        {ticks.map((tick) => (
          <div
            key={tick}
            aria-hidden
            className="border-rule pointer-events-none absolute right-0 left-8 border-t"
            style={{ bottom: `${(tick / max) * 100}%` }}
          >
            <span className="text-ink-muted absolute -top-2.5 -left-8 w-7 text-right text-xs tabular-nums">
              {formatNumber(tick, i18n.language)}
            </span>
          </div>
        ))}

        {data.map((day, i) => {
          const height = (day.count / max) * 100;
          return (
            <div
              key={day.date}
              className="relative flex flex-1 items-end justify-center px-px"
              onMouseEnter={() => setActive(i)}
            >
              {day.count > 0 && (
                <div
                  className="bg-brand w-full max-w-6 rounded-t-[4px]"
                  style={{ height: `${height}%` }}
                />
              )}
              {labelled.has(i) && day.count > 0 && active !== i && (
                <span
                  className="absolute text-xs font-semibold tabular-nums"
                  style={{ bottom: `calc(${height}% + 2px)` }}
                >
                  {formatNumber(day.count, i18n.language)}
                </span>
              )}
              {active === i && (
                <div
                  role="tooltip"
                  className="bg-ink pointer-events-none absolute z-10 w-max rounded-[var(--radius-control)] px-2 py-1 text-sm text-white"
                  style={{ bottom: `calc(${Math.min(height, 80)}% + 6px)` }}
                >
                  <span className="block">{formatLongDate(day.date, i18n.language)}</span>
                  <strong>{t('dashboard.complaintsCount', { count: day.count })}</strong>
                </div>
              )}
            </div>
          );
        })}
      </div>

      {/* x-axis: every other day, so labels never collide on a phone */}
      <div aria-hidden className="mt-1 flex pl-8">
        {data.map((day, i) => (
          <span key={day.date} className="text-ink-muted flex-1 text-center text-xs">
            {(data.length - 1 - i) % 2 === 0 ? formatShortDate(day.date, i18n.language) : ''}
          </span>
        ))}
      </div>

      <details className="mt-4">
        <summary className="text-link cursor-pointer text-sm underline underline-offset-2">
          {t('dashboard.showTable')}
        </summary>
        <table className="mt-2 w-full max-w-sm text-sm">
          <thead>
            <tr>
              <th className="border-line-soft text-ink-muted border-b py-1 text-left font-medium">
                {t('dashboard.day')}
              </th>
              <th className="border-line-soft text-ink-muted border-b py-1 text-right font-medium">
                {t('dashboard.received')}
              </th>
            </tr>
          </thead>
          <tbody>
            {data.map((day) => (
              <tr key={day.date}>
                <td className="border-rule border-b py-1">
                  {formatLongDate(day.date, i18n.language)}
                </td>
                <td className="border-rule border-b py-1 text-right tabular-nums">
                  {formatNumber(day.count, i18n.language)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </details>
    </figure>
  );
}

export interface MeterRow {
  key: string;
  label: string;
  count: number;
  /** Opens the complaints list filtered to this row. */
  to?: string;
}

/**
 * Counts per group as a meter list: name, bar and number on one line (the bar drops under the
 * name on narrow screens). Bars compare against the largest group in the list.
 */
export function MeterList({
  title,
  rows,
  emptyLabel,
}: {
  title: string;
  rows: MeterRow[];
  emptyLabel: string;
}) {
  const { i18n } = useTranslation();
  const max = Math.max(1, ...rows.map((row) => row.count));
  return (
    <section className="bg-surface border-rule border p-4 sm:p-5">
      <h2 className="mb-3 text-lg font-bold">{title}</h2>
      {rows.length === 0 ? (
        <p className="text-ink-muted">{emptyLabel}</p>
      ) : (
        <ul className="space-y-2.5">
          {rows.map((row) => (
            <li
              key={row.key}
              className="grid grid-cols-[1fr_auto] items-center gap-x-3 gap-y-1 sm:grid-cols-[minmax(0,14rem)_1fr_3.5rem]"
            >
              <span className="min-w-0 truncate text-base" title={row.label}>
                {row.to ? <Link to={row.to}>{row.label}</Link> : row.label}
              </span>
              <span className="text-right text-base font-semibold tabular-nums sm:order-last">
                {formatNumber(row.count, i18n.language)}
              </span>
              <span aria-hidden className="col-span-2 h-2 rounded-full bg-[#e6f1ec] sm:col-span-1">
                <span
                  className="bg-brand block h-2 rounded-full"
                  style={{ width: `${(row.count / max) * 100}%` }}
                />
              </span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
