"use client";

import { cx } from "./ui";

export interface BarRow {
  key: string;
  label: React.ReactNode;
  /** Plain-text label for the tooltip and screen readers. */
  text: string;
  sub?: React.ReactNode;
  leading?: React.ReactNode;
  value: number;
  /** Shown at the end of the bar; defaults to the value. */
  valueLabel?: string;
  /** Extra detail for the hover tooltip. */
  detail?: string;
}

/**
 * Ranked horizontal bars: one series, one hue (EA red), so no legend is needed;
 * the value sits at the end of each bar and the full detail is in the row's tooltip.
 * The whole row is the hover target. `max` lets several lists share a scale.
 */
export function BarList({ rows, max, unit, ariaLabel }: { rows: BarRow[]; max?: number; unit: string; ariaLabel: string }) {
  const top = Math.max(1, max ?? Math.max(0, ...rows.map((r) => r.value)));
  return (
    <ol className="w-full space-y-1" aria-label={ariaLabel}>
      {rows.map((r) => {
        const pct = (r.value / top) * 100;
        const tip = `${r.text}: ${r.valueLabel ?? r.value} ${unit}${r.detail ? ` (${r.detail})` : ""}`;
        return (
          <li
            key={r.key}
            title={tip}
            aria-label={tip}
            tabIndex={0}
            className="group grid grid-cols-[minmax(0,11rem)_1fr] items-center gap-3 rounded-md px-1 py-1 outline-none hover:bg-zinc-50 focus-visible:bg-zinc-50 sm:grid-cols-[minmax(0,14rem)_1fr]"
          >
            <span className="flex min-w-0 items-center gap-2">
              {r.leading}
              <span className="min-w-0 leading-tight">
                <span className="block truncate text-sm font-semibold">{r.label}</span>
                {r.sub && <span className="block truncate text-xs text-zinc-500">{r.sub}</span>}
              </span>
            </span>
            <span className="flex min-w-0 items-center gap-2">
              <span className="relative h-4 min-w-0 flex-1">
                <span className="absolute inset-y-[7px] left-0 right-0 border-b border-zinc-100" aria-hidden />
                {r.value > 0 && (
                  <span
                    className="absolute inset-y-0 left-0 rounded-r-[4px] bg-brand-600 transition-[width] group-hover:bg-brand-700"
                    style={{ width: `max(4px, ${pct}%)` }}
                    aria-hidden
                  />
                )}
              </span>
              <span className={cx("w-10 shrink-0 text-right text-sm tabular-nums", r.value ? "font-bold text-navy" : "text-zinc-400")}>
                {r.valueLabel ?? r.value}
              </span>
            </span>
          </li>
        );
      })}
    </ol>
  );
}
