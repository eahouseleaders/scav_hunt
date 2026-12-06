"use client";

import { useState } from "react";
import { cx } from "./ui";

/**
 * Event code entry shown as one box per character. A real (invisible) input sits
 * on top, so typing, pasting and the phone keyboard all behave normally.
 */
export function CodeInput({
  value,
  onChange,
  maxLength = 12,
  minBoxes = 6,
  autoFocus,
}: {
  value: string;
  onChange: (v: string) => void;
  maxLength?: number;
  minBoxes?: number;
  autoFocus?: boolean;
}) {
  const [focused, setFocused] = useState(false);
  const boxes = Math.min(maxLength, Math.max(minBoxes, value.length + 1));
  const active = Math.min(value.length, maxLength - 1);

  return (
    <div className="relative">
      <div className="flex gap-1.5" aria-hidden>
        {Array.from({ length: boxes }, (_, i) => (
          <span
            key={i}
            className={cx(
              "flex h-14 min-w-0 flex-1 items-center justify-center rounded-md border-2 bg-white font-mono text-2xl font-black",
              i < value.length ? "border-navy" : "border-zinc-300",
              focused && i === active && "border-brand-600 ring-2 ring-brand-100",
            )}
          >
            {value[i] ?? ""}
          </span>
        ))}
      </div>
      <input
        value={value}
        onChange={(e) => onChange(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, maxLength))}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        autoFocus={autoFocus}
        autoCapitalize="characters"
        autoComplete="off"
        autoCorrect="off"
        spellCheck={false}
        enterKeyHint="go"
        maxLength={maxLength}
        aria-label="Event code"
        className="absolute inset-0 h-full w-full cursor-text opacity-0"
      />
    </div>
  );
}
