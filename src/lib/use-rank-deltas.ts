"use client";

import { useEffect, useState } from "react";

type Ranks = Record<string, number>;
interface Snapshot {
  order: string;
  ranks: Ranks;
  /** Positive = moved up this many places, negative = moved down. */
  deltas: Record<string, number>;
}

function loadSaved(key: string): Ranks | null {
  try {
    return JSON.parse(localStorage.getItem(key) ?? "null") as Ranks | null;
  } catch {
    return null;
  }
}

/**
 * How many places each team has moved: since this phone last looked at the
 * ranking, and then live while the page is open. Pass rows in rank order.
 */
export function useRankDeltas(storageKey: string, rows: { team_id: string }[] | undefined) {
  const [snap, setSnap] = useState<Snapshot | null>(null);

  // Adjust state while rendering (React's documented pattern) when the order changes.
  const order = rows ? rows.map((r) => r.team_id).join(",") : null;
  if (rows && order !== null && snap?.order !== order) {
    const ranks: Ranks = Object.fromEntries(rows.map((r, i) => [r.team_id, i + 1]));
    const before = snap?.ranks ?? loadSaved(storageKey) ?? ranks;
    const deltas: Record<string, number> = {};
    for (const id of Object.keys(ranks)) {
      const d = (before[id] ?? ranks[id]) - ranks[id];
      if (d !== 0) deltas[id] = d;
    }
    setSnap({ order, ranks, deltas });
  }

  const saved = snap?.ranks;
  useEffect(() => {
    if (!saved) return;
    try {
      localStorage.setItem(storageKey, JSON.stringify(saved));
    } catch {
      /* ignore */
    }
  }, [saved, storageKey]);

  return snap?.deltas ?? {};
}
