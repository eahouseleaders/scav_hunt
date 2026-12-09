"use client";

import { cx } from "@/components/ui";
import { MISSION_SORTS, type MissionSort } from "@/lib/missions";

const LABELS: Record<MissionSort, string> = {
  default: "Time released",
  points: "Most points",
  alpha: "A to Z",
};

/** The three-way mission order switch, shared by the player and host mission lists. */
export function MissionSortToggle({ value, onChange, className }: { value: MissionSort; onChange: (next: MissionSort) => void; className?: string }) {
  return (
    <div className={cx("flex overflow-hidden rounded-md ring-1 ring-zinc-300", className)} role="group" aria-label="Mission order">
      {MISSION_SORTS.map((sort) => (
        <button
          key={sort}
          onClick={() => onChange(sort)}
          aria-pressed={value === sort}
          className={cx("px-2.5 py-1.5 font-semibold whitespace-nowrap", value === sort ? "bg-navy text-white" : "bg-white text-zinc-600")}
        >
          {LABELS[sort]}
        </button>
      ))}
    </div>
  );
}
