"use client";

import { useMemo } from "react";
import { useEventContext, useLeaderboard } from "@/components/event-context";
import { BarList } from "@/components/bar-list";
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
      <div className="space-y-4">
        <PointsChart eventId={event.id} teams={teams} submissions={submissions} startAt={event.starts_at} />
        <TopContributors />
      </div>
    </main>
  );
}

/**
 * Each team's three highest-scoring players, from the points on their approved submissions.
 * All teams share one scale so bars can be compared across teams.
 */
function TopContributors() {
  const { team: myTeam, teams, players, submissions } = useEventContext();

  const byTeam = useMemo(() => {
    const nameOf = new Map(players.map((p) => [p.user_id, p.display_name]));
    // team -> user -> points. Keyed by the submission's team, so points stay with the team they were scored for.
    const points = new Map<string, Map<string, number>>();
    for (const s of submissions) {
      if (s.status !== "approved" || s.points_awarded <= 0) continue;
      const users = points.get(s.team_id) ?? new Map<string, number>();
      users.set(s.user_id, (users.get(s.user_id) ?? 0) + s.points_awarded);
      points.set(s.team_id, users);
    }
    return teams.map((t) => ({
      team: t,
      top: [...(points.get(t.id) ?? new Map<string, number>())]
        .map(([userId, pts]) => ({ userId, pts, name: nameOf.get(userId) ?? "Former player" }))
        .sort((a, b) => b.pts - a.pts || a.name.localeCompare(b.name))
        .slice(0, 3),
    }));
  }, [teams, players, submissions]);

  const max = Math.max(1, ...byTeam.flatMap((t) => t.top.map((c) => c.pts)));

  return (
    <section className="rounded-md border border-zinc-300 bg-white p-4" aria-labelledby="top-contributors">
      <h2 id="top-contributors" className="font-bold">Top contributors</h2>
      <p className="mb-3 text-xs text-zinc-500">Each team&apos;s top 3 players, by points from approved submissions.</p>
      <div className="space-y-4">
        {byTeam.map(({ team: t, top }) => (
          <div key={t.id}>
            <p className="mb-1 flex min-w-0 items-center gap-2 text-sm font-bold">
              <TeamDot colour={t.colour} />
              <span className="truncate">{t.name}</span>
              {t.id === myTeam.id && <span className="text-xs font-semibold text-brand-600">(you)</span>}
            </p>
            {top.length === 0 ? (
              <p className="px-1 text-sm text-zinc-400">No points yet.</p>
            ) : (
              <BarList
                rows={top.map((c, i) => ({
                  key: c.userId,
                  label: c.name,
                  text: c.name,
                  leading: <span className="w-4 shrink-0 text-center text-xs font-black text-zinc-400">{i + 1}</span>,
                  value: c.pts,
                }))}
                max={max}
                unit="pts"
                ariaLabel={`Top contributors for ${t.name}`}
              />
            )}
          </div>
        ))}
      </div>
    </section>
  );
}
