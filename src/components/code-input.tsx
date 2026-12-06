"use client";

import { useState } from "react";
import { JOIN_CODE_LENGTH } from "@/lib/format";
import { cx } from "./ui";

/**
 * Event code entry shown as a fixed row of boxes, one per character. A real
 * (invisible) input sits on top, so typing, pasting and the phone keyboard all
 * behave normally.
 */
export function CodeInput({
  value,
  onChange,
  length = JOIN_CODE_LENGTH,
  autoFocus,
}: {
  value: string;
  onChange: (v: string) => void;
  length?: number;
  autoFocus?: boolean;
}) {
  const [focused, setFocused] = useState(false);
  const active = Math.min(value.length, length - 1);

  return (
    <div className="relative mx-auto max-w-xs">
      <div className="grid gap-2" style={{ gridTemplateColumns: `repeat(${length}, minmax(0, 1fr))` }} aria-hidden>
        {Array.from({ length }, (_, i) => (
          <span
            key={i}
            className={cx(
              "flex aspect-square min-w-0 items-center justify-center rounded-md border-2 bg-white font-mono text-2xl font-black",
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
        onChange={(e) => onChange(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, length))}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        autoFocus={autoFocus}
        autoCapitalize="characters"
        autoComplete="off"
        autoCorrect="off"
        spellCheck={false}
        enterKeyHint="go"
        maxLength={length}
        aria-label="Event code"
        className="absolute inset-0 h-full w-full cursor-text opacity-0"
      />
    </div>
  );
}
