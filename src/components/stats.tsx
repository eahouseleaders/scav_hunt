"use client";

import { useEffect, useRef, useState } from "react";
import { useReducedMotion } from "@/lib/use-reduced-motion";
import { ArrowDownIcon, ArrowUpIcon } from "./icons";
import { cx } from "./ui";

/** A number that counts up (or down) to its new value. Jumps straight there with reduced motion. */
export function CountUp({ value, className, ms = 700 }: { value: number; className?: string; ms?: number }) {
  const reduced = useReducedMotion();
  const [shown, setShown] = useState(value);
  const current = useRef(value);

  useEffect(() => {
    if (reduced || current.current === value) {
      current.current = value;
      return;
    }
    const from = current.current;
    const start = performance.now();
    let raf = 0;
    const tick = (now: number) => {
      const t = Math.min(1, (now - start) / ms);
      const eased = 1 - Math.pow(1 - t, 3);
      current.current = Math.round(from + (value - from) * eased);
      setShown(current.current);
      if (t < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [value, reduced, ms]);

  return <span className={cx("tabular-nums", className)}>{reduced ? value : shown}</span>;
}

/** Circular progress: red arc on a translucent track, with children in the middle. */
export function ProgressRing({
  value,
  total,
  size = 88,
  children,
}: {
  value: number;
  total: number;
  size?: number;
  children?: React.ReactNode;
}) {
  const r = 36;
  const c = 2 * Math.PI * r;
  const frac = total > 0 ? Math.min(1, value / total) : 0;
  return (
    <div className="relative shrink-0" style={{ width: size, height: size }}>
      <svg viewBox="0 0 88 88" className="-rotate-90" width={size} height={size} aria-hidden>
        <circle cx="44" cy="44" r={r} fill="none" stroke="currentColor" strokeOpacity="0.2" strokeWidth="8" />
        <circle
          cx="44"
          cy="44"
          r={r}
          fill="none"
          stroke="#E60000"
          strokeWidth="8"
          strokeLinecap="butt"
          strokeDasharray={c}
          strokeDashoffset={c * (1 - frac)}
          className="transition-[stroke-dashoffset] duration-700 motion-reduce:transition-none"
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center leading-none">{children}</div>
    </div>
  );
}

/** Small up/down marker for a team that moved places. Renders nothing when unchanged. */
export function RankArrow({ delta, className, onDark, large }: { delta?: number; className?: string; onDark?: boolean; large?: boolean }) {
  if (!delta) return null;
  const up = delta > 0;
  return (
    <span
      className={cx(
        "inline-flex items-center gap-0.5 font-bold tabular-nums",
        large ? "text-xl" : "text-xs",
        up ? (onDark ? "text-green-400" : "text-green-700") : onDark ? "text-brand-400" : "text-brand-600",
        className,
      )}
    >
      {up ? (
        <ArrowUpIcon className={large ? "h-5 w-5" : "h-3.5 w-3.5"} strokeWidth={2.5} />
      ) : (
        <ArrowDownIcon className={large ? "h-5 w-5" : "h-3.5 w-3.5"} strokeWidth={2.5} />
      )}
      {Math.abs(delta)}
      <span className="sr-only">{up ? ` places up` : ` places down`}</span>
    </span>
  );
}
