"use client";

import { useEffect, useMemo, useState } from "react";

const COLOURS = ["#4f46e5", "#22c55e", "#f59e0b", "#ef4444", "#ec4899", "#06b6d4"];

/** A short burst of CSS confetti. Re-fires whenever `fire` changes to a new truthy value. */
export function Confetti({ fire }: { fire: number | string | null }) {
  const [expired, setExpired] = useState<number | string | null>(null);

  // Pieces are derived from the trigger value, so each new `fire` gets a fresh burst.
  const pieces = useMemo(() => {
    if (!fire) return [];
    let seed = typeof fire === "number" ? fire : fire.length;
    const rnd = () => ((seed = (seed * 9301 + 49297) % 233280) / 233280);
    return Array.from({ length: 70 }, (_, i) => ({
      id: i,
      x: 10 + rnd() * 80,
      d: 0.9 + rnd() * 0.9,
      r: rnd() * 360,
      c: COLOURS[i % COLOURS.length],
      s: 6 + rnd() * 6,
    }));
  }, [fire]);

  useEffect(() => {
    if (!fire) return;
    const t = setTimeout(() => setExpired(fire), 2000);
    return () => clearTimeout(t);
  }, [fire]);

  if (!fire || expired === fire || pieces.length === 0) return null;
  return (
    <div className="pointer-events-none fixed inset-0 z-[60] overflow-hidden" aria-hidden>
      {pieces.map((p) => (
        <span
          key={p.id}
          className="confetti-piece absolute top-0 block"
          style={{
            left: `${p.x}%`,
            width: p.s,
            height: p.s * 0.6,
            background: p.c,
            transform: `rotate(${p.r}deg)`,
            animationDuration: `${p.d}s`,
          }}
        />
      ))}
    </div>
  );
}
