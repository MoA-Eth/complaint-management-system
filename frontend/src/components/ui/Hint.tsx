import type { ReactElement, ReactNode } from 'react';
import { Focusable, OverlayArrow, Tooltip, TooltipTrigger } from 'react-aria-components';

/** A plain link or button, which the tooltip can attach to. */
type FocusableChild = Parameters<typeof Focusable>[0]['children'];

/**
 * A short explanation shown on hover or keyboard focus. It opens in a layer of its own, so a
 * table's scroll edge never cuts it off, and flips to stay on screen.
 *
 * `focusable` children (a button or link) are used as they are; anything else (a tag, a date) is
 * wrapped so keyboard users can reach the hint too.
 */
export function Hint({
  text,
  children,
  focusable = false,
  label,
}: {
  text: ReactNode;
  children: ReactElement;
  /** true: a React Aria button; 'native': a plain link or button that is focusable already. */
  focusable?: boolean | 'native';
  /** A name for the trigger when its content is only an icon. */
  label?: string;
}) {
  return (
    <TooltipTrigger delay={350} closeDelay={100}>
      {focusable === true ? (
        children
      ) : focusable === 'native' ? (
        <Focusable>{children as FocusableChild}</Focusable>
      ) : (
        <Focusable>
          <button
            type="button"
            aria-label={label}
            className="focus-visible:outline-focus-ring inline-flex max-w-full cursor-default rounded-full border-0 bg-transparent p-0 text-left outline-none focus-visible:outline-2 focus-visible:outline-offset-2"
          >
            {children}
          </button>
        </Focusable>
      )}
      <Tooltip
        offset={8}
        className="z-[60] max-w-xs rounded-[var(--radius-control)] bg-[#1d2733] px-3 py-2 text-[0.8125rem] leading-snug font-normal text-white shadow-lg"
      >
        <OverlayArrow>
          <svg
            width={10}
            height={6}
            viewBox="0 0 10 6"
            className="fill-[#1d2733] [[data-placement=bottom]_&]:rotate-180 [[data-placement=left]_&]:-rotate-90 [[data-placement=right]_&]:rotate-90"
          >
            <path d="M0 0 L5 6 L10 0" />
          </svg>
        </OverlayArrow>
        {text}
      </Tooltip>
    </TooltipTrigger>
  );
}
