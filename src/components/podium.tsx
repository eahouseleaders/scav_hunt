"use client";

import type { LeaderboardRow } from "@/lib/types";
import { CountUp, RankArrow } from "./stats";
import { TeamDot, cx } from "./ui";

const place = [
  { label: "1st", height: "h-28", block: "bg-brand-600" },
  { label: "2nd", height: "h-20", block: "bg-navy" },
  { label: "3rd", height: "h-14", block: "bg-navy-800" },
];

/** Top three teams on a podium: 2nd, 1st, 3rd left to right. Needs at least three rows. */
export function Podium({
  rows,
  myTeamId,
  totalMissions,
  deltas,
  dark,
}: {
  rows: LeaderboardRow[];
  myTeamId?: string;
  totalMissions: number;
  deltas: Record<string, number>;
  dark?: boolean;
}) {
  const order = [1, 0, 2]; // visual order -> index into rows
  return (
    <ol className="grid grid-cols-3 items-end gap-2" aria-label="Top three teams">
      {order.map((i) => {
        const r = rows[i];
        if (!r) return <li key={i} />;
        const p = place[i];
        return (
          <li key={r.team_id} className="flex min-w-0 flex-col items-center text-center">
            <TeamDot colour={r.colour} className="mb-1 h-4 w-4" />
            <p className={cx("w-full truncate text-sm font-bold", dark && "text-white")}>
              {r.name}
              {r.team_id === myTeamId && <span className="ml-1 text-xs font-semibold text-brand-600">(you)</span>}
            </p>
            <p className={cx("text-2xl font-black", dark ? "text-white" : "text-navy")}>
              <CountUp value={r.total} />
            </p>
            <p className={cx("mb-1 flex items-center gap-1 text-xs", dark ? "text-white/70" : "text-zinc-500")}>
              {r.completed}/{totalMissions} missions
              <RankArrow delta={deltas[r.team_id]} onDark={dark} />
            </p>
            <div className={cx("flex w-full items-start justify-center pt-2 text-lg font-black text-white", p.height, p.block)}>{p.label}</div>
          </li>
        );
      })}
    </ol>
  );
}
