"use client";

import type { TeamRow } from "@/lib/types";
import { TeamDot, cx } from "./ui";

/** "All teams" plus one chip per team; wraps onto more lines on narrow screens. */
export function TeamFilter({
  teams,
  value,
  onChange,
  counts,
}: {
  teams: TeamRow[];
  value: string | null;
  onChange: (teamId: string | null) => void;
  /** Optional count shown after each team's name. */
  counts?: Map<string, number>;
}) {
  if (teams.length < 2) return null;
  const chip = (active: boolean) =>
    cx(
      "flex items-center gap-1.5 rounded-md px-3 py-1.5 text-sm font-semibold",
      active ? "bg-navy text-white" : "bg-white text-zinc-700 ring-1 ring-zinc-200",
    );
  return (
    <div className="flex flex-wrap gap-1.5" role="group" aria-label="Filter by team">
      <button type="button" onClick={() => onChange(null)} aria-pressed={value === null} className={chip(value === null)}>
        All teams
      </button>
      {teams.map((t) => (
        <button key={t.id} type="button" onClick={() => onChange(t.id)} aria-pressed={value === t.id} className={chip(value === t.id)}>
          <TeamDot colour={t.colour} />
          {t.name}
          {counts && <span className="opacity-70">({counts.get(t.id) ?? 0})</span>}
        </button>
      ))}
    </div>
  );
}
