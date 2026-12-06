"use client";

import { useEffect, useMemo, useState } from "react";
import { useHost } from "@/components/host-context";
import { useLeaderboard } from "@/components/event-context";
import { SignedImage } from "@/components/media";
import { useSignedUrls } from "@/lib/supabase/storage";
import { countdown } from "@/lib/format";
import { ClockIcon } from "@/components/icons";

/**
 * Projector view: big leaderboard + the latest posts, for the room.
 * Open it on the laptop plugged into the screen; it stays live.
 */
export default function ProjectorScreen() {
  const { event, submissions, missions, teams } = useHost();
  const lb = useLeaderboard(event.id);
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);

  const latest = useMemo(
    () => submissions.filter((s) => s.media_type && !s.hidden && s.status !== "rejected").slice(0, 12),
    [submissions],
  );
  const { data: urls } = useSignedUrls(latest.map((s) => s.thumb_path));
  const missionById = useMemo(() => new Map(missions.map((m) => [m.id, m])), [missions]);
  const teamById = useMemo(() => new Map(teams.map((t) => [t.id, t])), [teams]);
  const max = Math.max(1, ...(lb.data ?? []).map((r) => r.total));

  return (
    <div className="fixed inset-0 z-50 grid grid-cols-[2fr_3fr] bg-navy text-white">
      <section className="flex flex-col p-8">
        <h1 className="text-4xl font-black">{event.name}</h1>
        <p className="mt-1 font-mono text-2xl text-zinc-400">
          Join: {event.join_code}
          {event.ends_at && event.status === "live" && <span className="ml-6 inline-flex items-center gap-2 text-brand-400"><ClockIcon className="h-6 w-6" /> {countdown(event.ends_at, now)}</span>}
          {event.status === "ended" && <span className="ml-6 text-amber-300">Final standings</span>}
        </p>
        <ol className="mt-8 flex-1 space-y-3">
          {lb.data?.map((r, i) => (
            <li key={r.team_id} className="relative overflow-hidden rounded-md bg-navy-800 p-4">
              <div className="absolute inset-y-0 left-0 opacity-30 transition-all duration-1000" style={{ width: `${(r.total / max) * 100}%`, background: r.colour }} />
              <div className="relative flex items-center gap-4">
                <span className="w-10 text-3xl font-black text-zinc-500">{i + 1}</span>
                <span className="h-5 w-5 rounded-full" style={{ background: r.colour }} />
                <span className="flex-1 truncate text-3xl font-bold">{r.name}</span>
                <span className="text-4xl font-black tabular-nums">{r.total}</span>
              </div>
            </li>
          ))}
        </ol>
      </section>
      <section className="grid grid-cols-4 grid-rows-3 gap-2 p-4">
        {latest.map((s) => {
          const team = teamById.get(s.team_id);
          return (
            <figure key={s.id} className="relative overflow-hidden rounded-md bg-navy-800">
              <SignedImage path={s.thumb_path} alt="" urls={urls} className="h-full w-full object-cover" />
              <figcaption className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/80 to-transparent p-2 text-sm">
                <span className="mr-1 inline-block h-2.5 w-2.5 rounded-full" style={{ background: team?.colour }} />
                <span className="font-semibold">{team?.name}</span>
                <span className="text-zinc-300"> · {missionById.get(s.mission_id)?.title}</span>
              </figcaption>
            </figure>
          );
        })}
      </section>
    </div>
  );
}
