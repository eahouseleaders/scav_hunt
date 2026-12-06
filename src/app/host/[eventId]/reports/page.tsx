"use client";

import { useMemo, useState } from "react";
import { useHost } from "@/components/host-context";
import { useComments, useLeaderboard, useLikes, useReactions } from "@/components/event-context";
import { BarList, type BarRow } from "@/components/bar-list";
import { TeamFilter } from "@/components/team-filter";
import { Avatar } from "@/components/avatar";
import { Button, Card, Empty, TeamDot } from "@/components/ui";
import type { SubmissionRow } from "@/lib/types";

const PLAYERS_SHOWN = 15;
const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

/** Host reports: participation, posts per player, team and mission breakdowns, most-loved posts. */
export default function HostReports() {
  const { event, submissions, players, teams, missions } = useHost();
  const lb = useLeaderboard(event.id);
  const likes = useLikes(event.id);
  const comments = useComments(event.id);
  const reactions = useReactions(event.id);
  const [teamId, setTeamId] = useState<string | null>(null);
  const [showAll, setShowAll] = useState(false);

  const teamById = useMemo(() => new Map(teams.map((t) => [t.id, t])), [teams]);
  const live = useMemo(() => submissions.filter((s) => s.status !== "rejected"), [submissions]);

  const totals = useMemo(() => {
    const approved = submissions.filter((s) => s.status === "approved");
    const posters = new Set(live.map((s) => s.user_id));
    const done = new Set(live.map((s) => `${s.team_id}:${s.mission_id}`)).size;
    const slots = teams.length * missions.length;
    return {
      approved: approved.length,
      pending: submissions.filter((s) => s.status === "pending").length,
      rejected: submissions.filter((s) => s.status === "rejected").length,
      points: approved.reduce((a, s) => a + s.points_awarded, 0),
      posters: posters.size,
      completion: slots ? Math.round((done / slots) * 100) : 0,
      done,
      slots,
      photos: live.filter((s) => s.media_type === "photo").length,
      videos: live.filter((s) => s.media_type === "video").length,
      texts: live.filter((s) => !s.media_type).length,
    };
  }, [submissions, live, teams.length, missions.length]);

  // Posts per player, most first. Rejected posts are counted separately and not in the bar.
  const playerRows = useMemo(() => {
    const by = new Map<string, SubmissionRow[]>();
    for (const s of submissions) by.set(s.user_id, [...(by.get(s.user_id) ?? []), s]);
    return players
      .filter((p) => !teamId || p.team_id === teamId)
      .map((p) => {
        const all = by.get(p.user_id) ?? [];
        const posts = all.filter((s) => s.status !== "rejected");
        const approved = all.filter((s) => s.status === "approved");
        const team = teamById.get(p.team_id);
        const row: BarRow = {
          key: p.user_id,
          text: `${p.display_name} (${team?.name ?? "no team"})`,
          label: p.display_name,
          sub: (
            <span className="inline-flex items-center gap-1">
              {team && <TeamDot colour={team.colour} />}
              {team?.name ?? "No team"}
            </span>
          ),
          leading: <Avatar player={p} className="h-7 w-7 text-xs" />,
          value: posts.length,
          detail: [
            `${approved.length} approved`,
            `${posts.length - approved.length} pending`,
            `${all.length - posts.length} rejected`,
            `${approved.reduce((a, s) => a + s.points_awarded, 0)} pts`,
          ].join(", "),
        };
        return row;
      })
      .sort((a, b) => b.value - a.value || a.text.localeCompare(b.text));
  }, [players, submissions, teamId, teamById]);
  const silent = playerRows.filter((r) => r.value === 0).length;

  const teamStats = useMemo(
    () =>
      teams
        .map((t) => {
          const mine = live.filter((s) => s.team_id === t.id);
          const roster = players.filter((p) => p.team_id === t.id);
          const active = new Set(mine.map((s) => s.user_id)).size;
          const row = lb.data?.find((r) => r.team_id === t.id);
          return {
            team: t,
            players: roster.length,
            active,
            posts: mine.length,
            points: row?.total ?? 0,
            done: new Set(mine.map((s) => s.mission_id)).size,
          };
        })
        .sort((a, b) => b.points - a.points || b.posts - a.posts),
    [teams, live, players, lb.data],
  );

  const missionRows = useMemo<BarRow[]>(
    () =>
      missions.map((m) => {
        const subs = live.filter((s) => s.mission_id === m.id);
        const teamsDone = new Set(subs.map((s) => s.team_id)).size;
        const pending = subs.filter((s) => s.status === "pending").length;
        return {
          key: m.id,
          text: m.title,
          label: m.title,
          sub: `${m.type} · ${m.points} pts`,
          value: teamsDone,
          valueLabel: `${teamsDone}/${teams.length}`,
          detail: pending ? `${pending} waiting for review` : undefined,
        };
      }),
    [missions, live, teams.length],
  );

  const loved = useMemo(() => {
    const score = new Map<string, { likes: number; comments: number; reactions: number }>();
    const bump = (id: string, k: "likes" | "comments" | "reactions") => {
      const v = score.get(id) ?? { likes: 0, comments: 0, reactions: 0 };
      v[k]++;
      score.set(id, v);
    };
    for (const l of likes.data ?? []) bump(l.submission_id, "likes");
    for (const c of comments.data ?? []) bump(c.submission_id, "comments");
    for (const r of reactions.data ?? []) bump(r.submission_id, "reactions");
    return [...score.entries()]
      .map(([id, v]) => ({ s: submissions.find((x) => x.id === id), ...v, total: v.likes + v.comments + v.reactions }))
      .filter((x): x is typeof x & { s: SubmissionRow } => !!x.s)
      .sort((a, b) => b.total - a.total)
      .slice(0, 5);
  }, [likes.data, comments.data, reactions.data, submissions]);

  const shown = showAll ? playerRows : playerRows.slice(0, PLAYERS_SHOWN);

  return (
    <main className="space-y-4 p-4">
      <section className="grid grid-cols-2 gap-3 lg:grid-cols-4" aria-label="Totals">
        <Tile
          label="Players who posted"
          value={players.length ? `${Math.round((totals.posters / players.length) * 100)}%` : "–"}
          sub={`${totals.posters} of ${plural(players.length, "player")}`}
        />
        <Tile label="Posts" value={live.length} sub={`${totals.approved} approved · ${totals.pending} pending · ${totals.rejected} rejected`} />
        <Tile label="Missions completed" value={`${totals.completion}%`} sub={`${totals.done} of ${totals.slots} team–mission pairs`} />
        <Tile label="Points awarded" value={totals.points} sub={`${totals.photos} photos · ${totals.videos} videos · ${totals.texts} answers`} />
        <Tile label="Likes" value={likes.data?.length ?? 0} />
        <Tile label="Reactions" value={reactions.data?.length ?? 0} />
        <Tile label="Comments" value={comments.data?.length ?? 0} />
        <Tile label="Avg posts per player" value={players.length ? (live.length / players.length).toFixed(1) : "–"} />
      </section>

      <Card>
        <div className="mb-3 flex flex-wrap items-baseline gap-x-3 gap-y-1">
          <h2 className="font-bold">Posts per player</h2>
          <span className="text-xs text-zinc-500">
            Most first · rejected posts not counted{silent ? ` · ${plural(silent, "player")} with no posts yet` : ""}
          </span>
        </div>
        <div className="mb-3">
          <TeamFilter teams={teams} value={teamId} onChange={setTeamId} />
        </div>
        {playerRows.length === 0 ? (
          <Empty art="missions" title="No players yet" />
        ) : (
          <>
            <BarList rows={shown} unit="posts" ariaLabel="Posts per player, most first" />
            {playerRows.length > PLAYERS_SHOWN && (
              <Button variant="ghost" className="mt-2 w-full py-2 text-sm" onClick={() => setShowAll((v) => !v)}>
                {showAll ? "Show top 15" : `Show all ${playerRows.length} players`}
              </Button>
            )}
          </>
        )}
      </Card>

      <Card className="overflow-x-auto">
        <h2 className="mb-3 font-bold">Teams</h2>
        <table className="w-full min-w-[520px] text-sm">
          <thead>
            <tr className="border-b border-zinc-200 text-left text-xs uppercase tracking-wider text-zinc-500">
              <th className="py-2 pr-3 font-bold">Team</th>
              <th className="py-2 pr-3 text-right font-bold">Points</th>
              <th className="py-2 pr-3 text-right font-bold">Missions</th>
              <th className="py-2 pr-3 text-right font-bold">Posts</th>
              <th className="py-2 pr-3 text-right font-bold">Players posting</th>
              <th className="py-2 text-right font-bold">Posts / player</th>
            </tr>
          </thead>
          <tbody>
            {teamStats.map((t) => (
              <tr key={t.team.id} className="border-b border-zinc-100 last:border-0">
                <td className="py-2 pr-3">
                  <span className="flex items-center gap-2 font-semibold">
                    <TeamDot colour={t.team.colour} /> {t.team.name}
                  </span>
                </td>
                <td className="py-2 pr-3 text-right font-bold tabular-nums text-navy">{t.points}</td>
                <td className="py-2 pr-3 text-right tabular-nums">
                  {t.done}/{missions.length}
                </td>
                <td className="py-2 pr-3 text-right tabular-nums">{t.posts}</td>
                <td className="py-2 pr-3 text-right tabular-nums">
                  {t.active}/{t.players}
                </td>
                <td className="py-2 text-right tabular-nums">{t.players ? (t.posts / t.players).toFixed(1) : "–"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </Card>

      <Card>
        <div className="mb-3 flex flex-wrap items-baseline gap-x-3">
          <h2 className="font-bold">Mission completion</h2>
          <span className="text-xs text-zinc-500">Teams that completed each mission, out of {teams.length}</span>
        </div>
        {missionRows.length === 0 ? (
          <Empty art="missions" title="No missions yet" />
        ) : (
          <BarList rows={missionRows} max={teams.length} unit="teams" ariaLabel="Teams that completed each mission" />
        )}
      </Card>

      <Card>
        <h2 className="mb-3 font-bold">Most-loved posts</h2>
        {loved.length === 0 ? (
          <p className="text-sm text-zinc-500">No likes, reactions or comments yet.</p>
        ) : (
          <ol className="space-y-2">
            {loved.map(({ s, likes: l, reactions: r, comments: c }, i) => {
              const team = teamById.get(s.team_id);
              const who = players.find((p) => p.user_id === s.user_id);
              return (
                <li key={s.id} className="flex items-center gap-3 text-sm">
                  <span className="w-5 text-right font-bold tabular-nums text-zinc-400">{i + 1}</span>
                  <Avatar player={who} className="h-7 w-7 text-xs" />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-semibold">{missions.find((m) => m.id === s.mission_id)?.title ?? "Mission"}</span>
                    <span className="flex items-center gap-1 truncate text-xs text-zinc-500">
                      {team && <TeamDot colour={team.colour} />}
                      {who?.display_name ?? "Player"} · {team?.name ?? "Team"}
                    </span>
                  </span>
                  <span className="shrink-0 text-xs tabular-nums text-zinc-600">
                    {plural(l, "like")} · {plural(r, "reaction")} · {plural(c, "comment")}
                  </span>
                </li>
              );
            })}
          </ol>
        )}
      </Card>
    </main>
  );
}

function Tile({ label, value, sub }: { label: string; value: string | number; sub?: string }) {
  return (
    <div className="h-full rounded-md border border-zinc-300 bg-white p-4">
      <p className="text-xs font-bold uppercase tracking-wider text-zinc-500">{label}</p>
      <p className="mt-1 truncate text-3xl font-black tabular-nums text-navy">{value}</p>
      {sub && <p className="text-xs text-zinc-500">{sub}</p>}
    </div>
  );
}
