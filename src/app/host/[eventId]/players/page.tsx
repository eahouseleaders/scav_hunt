"use client";

import { useState } from "react";
import { useHost } from "@/components/host-context";
import { TeamFilter } from "@/components/team-filter";
import { Avatar } from "@/components/avatar";
import { errorMessage, timeAgo } from "@/lib/format";
import type { PlayerRow } from "@/lib/types";
import { Badge, Button, Card, Empty, ErrorBox, Input, TeamDot } from "@/components/ui";

export default function HostPlayers() {
  const { identity, teams, players, submissions, refresh } = useHost();
  const [error, setError] = useState<string | null>(null);
  const [q, setQ] = useState("");
  const [teamId, setTeamId] = useState<string | null>(null);

  const list = players.filter(
    (p) => (!teamId || p.team_id === teamId) && p.display_name.toLowerCase().includes(q.toLowerCase()),
  );
  const perTeam = new Map<string, number>();
  for (const p of players) perTeam.set(p.team_id, (perTeam.get(p.team_id) ?? 0) + 1);
  const byPlayer = (p: PlayerRow) => submissions.filter((s) => s.user_id === p.user_id).length;

  async function patch(p: PlayerRow, values: Partial<PlayerRow>) {
    setError(null);
    const { error } = await identity.supabase
      .from("players")
      .update(values)
      .eq("event_id", p.event_id)
      .eq("user_id", p.user_id);
    if (error) setError(errorMessage(error));
    refresh();
  }

  async function remove(p: PlayerRow) {
    if (!confirm(`Remove ${p.display_name}? They can rejoin with the team password.`)) return;
    const { error } = await identity.supabase.from("players").delete().eq("event_id", p.event_id).eq("user_id", p.user_id);
    if (error) setError(errorMessage(error));
    refresh();
  }

  return (
    <main className="p-4">
      <div className="mb-3 flex items-center gap-3">
        <h2 className="font-bold">
          {teamId ? `${list.length} of ${players.length}` : players.length} players
        </h2>
        <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search" className="ml-auto max-w-xs py-2" />
      </div>
      <div className="mb-3">
        <TeamFilter teams={teams} value={teamId} onChange={setTeamId} counts={perTeam} />
      </div>
      {error && <ErrorBox>{error}</ErrorBox>}
      {list.length === 0 ? (
        <Empty
          art="missions"
          title={players.length === 0 ? "No players yet" : "No matching players"}
          body={players.length === 0 ? "Players appear here as they join. Share the QR code from the Settings tab." : "Try another team or search."}
        />
      ) : (
        <ul className="space-y-2">
          {list.map((p) => {
            const team = teams.find((t) => t.id === p.team_id);
            return (
              <li key={p.user_id}>
                <Card className="flex flex-wrap items-center gap-3">
                  <Avatar player={p} />
                  <Input
                    defaultValue={p.display_name}
                    onBlur={(e) => e.target.value.trim() !== p.display_name && patch(p, { display_name: e.target.value.trim() })}
                    className="max-w-[200px] py-2 font-semibold"
                  />
                  <Badge>{p.is_guest ? "guest" : "signed in"}</Badge>
                  <span className="text-xs text-zinc-500">joined {timeAgo(p.joined_at)} · {byPlayer(p)} posts</span>
                  <span className="ml-auto flex items-center gap-2">
                    {team && <TeamDot colour={team.colour} />}
                    <select
                      value={p.team_id}
                      onChange={(e) => patch(p, { team_id: e.target.value })}
                      className="rounded-md border border-zinc-300 px-2 py-1.5 text-sm"
                    >
                      {teams.map((t) => (
                        <option key={t.id} value={t.id}>{t.name}</option>
                      ))}
                    </select>
                    <Button variant="ghost" className="px-3 py-1.5 text-sm text-red-600" onClick={() => remove(p)}>Remove</Button>
                  </span>
                </Card>
              </li>
            );
          })}
        </ul>
      )}
    </main>
  );
}
