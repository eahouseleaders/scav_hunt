"use client";

import { useEventContext, useLeaderboard } from "@/components/event-context";
import { TeamDot, cx } from "@/components/ui";
import { ListSkeleton } from "@/components/skeletons";
import { PointsChart } from "@/components/points-chart";
import { Podium } from "@/components/podium";
import { CountUp, RankArrow } from "@/components/stats";
import { useRankDeltas } from "@/lib/use-rank-deltas";

export default function LeaderboardPage() {
  const { event, team, missions, teams, submissions } = useEventContext();
  const lb = useLeaderboard(event.id);
  const deltas = useRankDeltas(`scav:ranks:${event.id}`, lb.data);
  if (!lb.data) return <ListSkeleton rows={4} label="Loading leaderboard…" />;

  const rows = lb.data;
  const max = Math.max(1, ...rows.map((r) => r.total));
  // With three or more teams the top three go on the podium and the rest in a list.
  const podium = rows.length >= 3;
  const listStart = podium ? 3 : 0;

  return (
    <main className="flex flex-1 flex-col gap-4 p-4 lg:grid lg:grid-cols-2 lg:items-start lg:gap-6">
      <div className="space-y-4">
        {podium && (
          <section className="rounded-md border border-zinc-300 bg-white px-3 pt-5">
            <Podium rows={rows} myTeamId={team.id} totalMissions={missions.length} deltas={deltas} />
          </section>
        )}
        {rows.length > listStart && (
          <ol start={listStart + 1} className="space-y-2">
            {rows.slice(listStart).map((r, n) => {
              const i = n + listStart;
              return (
                <li
                  key={r.team_id}
                  className={cx(
                    "relative overflow-hidden rounded-md bg-white p-4 shadow-sm ring-1",
                    r.team_id === team.id ? "ring-brand-400" : "ring-zinc-300",
                  )}
                >
                  <div
                    className="absolute inset-y-0 left-0 opacity-10 transition-all duration-700"
                    style={{ width: `${(r.total / max) * 100}%`, background: r.colour }}
                  />
                  <div className="relative flex items-center gap-3">
                    <span className="w-8 text-center text-lg font-black text-zinc-400">{i + 1}</span>
                    <TeamDot colour={r.colour} className="h-4 w-4" />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate font-bold">
                        {r.name} {r.team_id === team.id && <span className="text-xs font-semibold text-brand-600">(you)</span>}
                      </span>
                      <span className="flex items-center gap-2 text-xs text-zinc-500">
                        {r.completed} / {missions.length} missions
                        <RankArrow delta={deltas[r.team_id]} />
                      </span>
                    </span>
                    <CountUp value={r.total} className="text-2xl font-black" />
                  </div>
                </li>
              );
            })}
          </ol>
        )}
        <p className="text-center text-xs text-zinc-400">Ties go to the team that got there first.</p>
      </div>
      <div>
        <PointsChart eventId={event.id} teams={teams} submissions={submissions} startAt={event.starts_at} />
      </div>
    </main>
  );
}
