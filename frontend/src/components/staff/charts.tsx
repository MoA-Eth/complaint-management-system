import { useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import { Icon, type IconName } from '@/components/staff/Icon';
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
  icon,
  share,
}: {
  label: string;
  value: number;
  note?: string;
  /** Red figure, for counts that need action (overdue). */
  tone?: 'danger';
  /** Shown instead of the formatted value, e.g. a unit or "Not yet". */
  display?: string;
  icon?: IconName;
  /** 0 to 1: drawn as a thin bar under the figure (the note says what it is a share of). */
  share?: number;
}) {
  const { i18n } = useTranslation();
  const danger = tone === 'danger' && value > 0;
  return (
    <div className="border-line-soft bg-surface relative overflow-hidden rounded-[var(--radius-card)] border px-5 pt-5 pb-4 shadow-[0_1px_2px_rgb(0_0_0/0.05)]">
      <span
        aria-hidden
        className={`absolute inset-x-0 top-0 h-1 ${danger ? 'bg-error' : 'bg-brand'}`}
      />
      <div className="flex items-start justify-between gap-3">
        <p className="text-ink-muted text-sm font-semibold">{label}</p>
        {icon && (
          <span
            aria-hidden
            className={`grid size-9 shrink-0 place-items-center rounded-full sm:size-10 ${danger ? 'bg-error/10 text-error' : 'bg-brand/10 text-brand'}`}
          >
            <Icon name={icon} />
          </span>
        )}
      </div>
      <p
        className={`mt-1 text-4xl leading-tight font-bold tabular-nums ${danger ? 'text-error' : ''}`}
      >
        {display ?? formatCompact(value, i18n.language)}
      </p>
      {share !== undefined && (
        <span aria-hidden className="bg-surface-muted mt-3 block h-1.5 rounded-full">
          <span
            className={`block h-1.5 rounded-full ${danger ? 'bg-error' : 'bg-brand'}`}
            style={{ width: `${Math.min(1, Math.max(0, share)) * 100}%` }}
          />
        </span>
      )}
      {note && <p className="text-ink-muted mt-2 text-sm">{note}</p>}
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

/** Received and closed series of the monthly trend: green solid, blue dashed (validated pair). */
const RECEIVED_COLOUR = '#00703c';
const CLOSED_COLOUR = '#1d5a9e';

/** "Sep" (or "Sep 2026" with the year), from "2026-09". */
function monthLabel(month: string, language: string, withYear = false): string {
  const [year, m] = month.split('-').map(Number);
  return new Intl.DateTimeFormat(language === 'en' ? 'en-GB' : language, {
    month: withYear ? 'long' : 'short',
    ...(withYear ? { year: 'numeric' } : {}),
    timeZone: 'UTC',
  }).format(new Date(Date.UTC(year, m - 1, 1)));
}

/**
 * Received (solid green, shaded) and closed (dashed blue) per month, on one axis. Hovering a month
 * shows both counts; the same numbers are in the table below it.
 */
export function MonthlyTrend({
  title,
  lead,
  data,
}: {
  title: string;
  lead: string;
  data: { month: string; received: number; closed: number }[];
}) {
  const { t, i18n } = useTranslation();
  const [active, setActive] = useState<number | null>(null);
  const max = niceMax(Math.max(0, ...data.flatMap((d) => [d.received, d.closed])));
  const ticks = [0, max / 2, max];
  const x = (i: number) => (data.length > 1 ? (i / (data.length - 1)) * 100 : 50);
  const y = (value: number) => 100 - (value / max) * 100;
  const line = (key: 'received' | 'closed') =>
    data.map((d, i) => `${i === 0 ? 'M' : 'L'}${x(i)},${y(d[key])}`).join(' ');
  const area = `${line('received')} L${x(data.length - 1)},100 L${x(0)},100 Z`;
  const step = data.length > 1 ? 100 / (data.length - 1) : 100;
  const point = active === null ? null : data[active];
  const legend = [
    { key: 'received', label: t('dashboard.legendReceived'), colour: RECEIVED_COLOUR, dash: '' },
    { key: 'closed', label: t('dashboard.legendClosed'), colour: CLOSED_COLOUR, dash: '4 3' },
  ];

  return (
    <figure className="bg-surface border-line-soft h-full rounded-[var(--radius-card)] border p-4 sm:p-5">
      <figcaption className="mb-4 flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold">{title}</h2>
          <p className="text-ink-muted text-sm">{lead}</p>
        </div>
        <ul className="flex gap-2 text-xs font-semibold">
          {legend.map((item) => (
            <li
              key={item.key}
              className="bg-surface-muted flex items-center gap-1.5 rounded-full px-2.5 py-1"
            >
              <svg aria-hidden width="16" height="4" className="shrink-0">
                <line
                  x1="0"
                  y1="2"
                  x2="16"
                  y2="2"
                  stroke={item.colour}
                  strokeWidth="2"
                  strokeDasharray={item.dash}
                />
              </svg>
              {item.label}
            </li>
          ))}
        </ul>
      </figcaption>

      <p className="sr-only">{t('dashboard.monthlyAria')}</p>
      <div aria-hidden className="relative h-52 pl-9" onMouseLeave={() => setActive(null)}>
        {ticks.map((tick) => (
          <div
            key={tick}
            className="border-line-soft pointer-events-none absolute right-0 left-9 border-t border-dashed"
            style={{ bottom: `${(tick / max) * 100}%` }}
          >
            <span className="text-ink-muted absolute -top-2.5 -left-9 w-8 text-right text-xs tabular-nums">
              {formatNumber(tick, i18n.language)}
            </span>
          </div>
        ))}
        <div className="absolute inset-y-0 right-0 left-9">
          <svg
            viewBox="0 0 100 100"
            preserveAspectRatio="none"
            className="size-full overflow-visible"
          >
            <path d={area} fill={RECEIVED_COLOUR} fillOpacity="0.1" />
            <path
              d={line('closed')}
              fill="none"
              stroke={CLOSED_COLOUR}
              strokeWidth="2"
              strokeDasharray="5 4"
              vectorEffect="non-scaling-stroke"
            />
            <path
              d={line('received')}
              fill="none"
              stroke={RECEIVED_COLOUR}
              strokeWidth="2"
              vectorEffect="non-scaling-stroke"
            />
          </svg>
          {active !== null && point && (
            <>
              <div
                className="bg-ink-muted pointer-events-none absolute inset-y-0 w-px"
                style={{ left: `${x(active)}%` }}
              />
              {(['received', 'closed'] as const).map((key) => (
                <span
                  key={key}
                  className="border-surface pointer-events-none absolute size-2.5 -translate-x-1/2 translate-y-1/2 rounded-full border-2"
                  style={{
                    left: `${x(active)}%`,
                    bottom: `${100 - y(point[key])}%`,
                    background: key === 'received' ? RECEIVED_COLOUR : CLOSED_COLOUR,
                  }}
                />
              ))}
              <div
                role="tooltip"
                className="bg-ink pointer-events-none absolute top-0 z-10 w-max rounded-[var(--radius-control)] px-2 py-1 text-sm text-white"
                style={
                  x(active) > 60
                    ? { right: `calc(${100 - x(active)}% + 8px)` }
                    : { left: `calc(${x(active)}% + 8px)` }
                }
              >
                <span className="block">{monthLabel(point.month, i18n.language, true)}</span>
                <span className="block">
                  {t('dashboard.legendReceived')}:{' '}
                  <strong>{formatNumber(point.received, i18n.language)}</strong>
                </span>
                <span className="block">
                  {t('dashboard.legendClosed')}:{' '}
                  <strong>{formatNumber(point.closed, i18n.language)}</strong>
                </span>
              </div>
            </>
          )}
          {/* Hover targets: a band around each month, wider than the line. */}
          {data.map((d, i) => (
            <div
              key={d.month}
              className="absolute inset-y-0"
              style={{ left: `${Math.max(0, x(i) - step / 2)}%`, width: `${step}%` }}
              onMouseEnter={() => setActive(i)}
            />
          ))}
        </div>
      </div>
      <div aria-hidden className="relative mt-2 ml-9 h-4">
        {data.map((d, i) => (
          <span
            key={d.month}
            className="text-ink-muted absolute -translate-x-1/2 text-xs"
            style={{ left: `${x(i)}%` }}
          >
            {monthLabel(d.month, i18n.language)}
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
                {t('dashboard.month')}
              </th>
              <th className="border-line-soft text-ink-muted border-b py-1 text-right font-medium">
                {t('dashboard.legendReceived')}
              </th>
              <th className="border-line-soft text-ink-muted border-b py-1 text-right font-medium">
                {t('dashboard.legendClosed')}
              </th>
            </tr>
          </thead>
          <tbody>
            {data.map((d) => (
              <tr key={d.month}>
                <td className="border-rule border-b py-1">
                  {monthLabel(d.month, i18n.language, true)}
                </td>
                <td className="border-rule border-b py-1 text-right tabular-nums">
                  {formatNumber(d.received, i18n.language)}
                </td>
                <td className="border-rule border-b py-1 text-right tabular-nums">
                  {formatNumber(d.closed, i18n.language)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </details>
    </figure>
  );
}

/** One bar per channel: its count and share of all received. */
export function ChannelShare({
  title,
  lead,
  rows,
  footer,
}: {
  title: string;
  lead: string;
  rows: { key: string; label: string; count: number }[];
  footer?: ReactNode;
}) {
  const { t, i18n } = useTranslation();
  const total = rows.reduce((sum, row) => sum + row.count, 0);
  return (
    <section className="bg-surface border-line-soft h-full rounded-[var(--radius-card)] border p-4 sm:p-5">
      <h2 className="text-lg font-bold">{title}</h2>
      <p className="text-ink-muted mb-4 text-sm">{lead}</p>
      {rows.length === 0 ? (
        <p className="text-ink-muted">{t('dashboard.none')}</p>
      ) : (
        <ul className="space-y-4">
          {rows.map((row) => {
            const percent = total > 0 ? Math.round((row.count / total) * 100) : 0;
            return (
              <li key={row.key}>
                <div className="mb-1 flex justify-between gap-2 text-sm">
                  <span className="font-semibold">{row.label}</span>
                  <span className="tabular-nums">
                    {t('dashboard.channelShare', {
                      count: formatNumber(row.count, i18n.language),
                      percent,
                    })}
                  </span>
                </div>
                <div className="bg-surface-muted h-2 rounded-full">
                  <div
                    className="bg-brand h-2 rounded-full"
                    style={{ width: `${Math.max(percent, row.count > 0 ? 2 : 0)}%` }}
                  />
                </div>
              </li>
            );
          })}
        </ul>
      )}
      {footer && (
        <div className="border-line-soft text-ink-muted mt-4 border-t pt-3 text-sm">{footer}</div>
      )}
    </section>
  );
}
