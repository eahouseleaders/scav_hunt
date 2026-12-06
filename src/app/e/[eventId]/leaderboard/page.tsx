"use client";

import { useEventContext, useLeaderboard } from "@/components/event-context";
import { Loading, TeamDot, cx } from "@/components/ui";
import { PointsChart } from "@/components/points-chart";

const medals = ["🥇", "🥈", "🥉"];

export default function LeaderboardPage() {
  const { event, team, missions, teams, submissions } = useEventContext();
  const lb = useLeaderboard(event.id);
  if (!lb.data) return <Loading />;

  const max = Math.max(1, ...lb.data.map((r) => r.total));

  return (
    <main className="flex flex-1 flex-col p-4">
      <ol className="space-y-2">
        {lb.data.map((r, i) => (
          <li
            key={r.team_id}
            className={cx(
              "relative overflow-hidden rounded-2xl bg-white p-4 shadow-sm ring-1",
              r.team_id === team.id ? "ring-indigo-400" : "ring-zinc-100",
            )}
          >
            <div
              className="absolute inset-y-0 left-0 opacity-10 transition-all duration-700"
              style={{ width: `${(r.total / max) * 100}%`, background: r.colour }}
            />
            <div className="relative flex items-center gap-3">
              <span className="w-8 text-center text-2xl">{medals[i] ?? <span className="text-base font-bold text-zinc-400">{i + 1}</span>}</span>
              <TeamDot colour={r.colour} className="h-4 w-4" />
              <span className="min-w-0 flex-1">
                <span className="block truncate font-bold">
                  {r.name} {r.team_id === team.id && <span className="text-xs font-semibold text-indigo-600">(you)</span>}
                </span>
                <span className="block text-xs text-zinc-500">
                  {r.completed} / {missions.length} missions
                </span>
              </span>
              <span className="text-2xl font-black tabular-nums">{r.total}</span>
            </div>
          </li>
        ))}
      </ol>
      <p className="mt-4 text-center text-xs text-zinc-400">Ties go to the team that got there first.</p>
      <div className="mt-4">
        <PointsChart eventId={event.id} teams={teams} submissions={submissions} startAt={event.starts_at} />
      </div>
    </main>
  );
}
