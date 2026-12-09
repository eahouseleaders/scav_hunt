"use client";

import { useMemo, useState } from "react";
import { useEventContext, useLeaderboard } from "@/components/event-context";
import { MissionSheet } from "@/components/mission-sheet";
import { Badge, Empty, PointsChip, cx } from "@/components/ui";
import { CountUp, ProgressRing } from "@/components/stats";
import { InstallPrompt } from "@/components/install-prompt";
import { CameraIcon, LockIcon, PencilIcon, VideoIcon } from "@/components/icons";
import { VIDEO_MAX_SECONDS } from "@/lib/media/video";
import { sortByPointsDesc } from "@/lib/missions";
import { useLocalFlag } from "@/lib/local-flag";
import type { MissionRow } from "@/lib/types";

const typeIcon: Record<MissionRow["type"], React.ComponentType<{ className?: string }>> = {
  photo: CameraIcon,
  video: VideoIcon,
  text: PencilIcon,
};

/** One line that tells a player what to do, so they don't need to open the mission to find out. */
function howTo(m: MissionRow): string {
  switch (m.type) {
    case "photo":
      return m.capture_only ? "Take a photo with your camera" : "Take or choose a photo";
    case "video":
      return `Record a video, up to ${VIDEO_MAX_SECONDS} s`;
    case "text":
      return "Type your answer";
  }
}

export default function MissionsPage() {
  const { event, team, teams, missions, mySubmissionByMission, isOpen } = useEventContext();
  const lb = useLeaderboard(event.id);
  const myRow = lb.data?.find((r) => r.team_id === team.id);
  const myTotal = myRow?.total ?? 0;
  const rank = lb.data ? lb.data.findIndex((r) => r.team_id === team.id) + 1 : 0;
  const titleOf = (id: string) => missions.find((m) => m.id === id)?.title ?? "another mission";
  /** Why a mission is locked for this team, or null when it's open. Mirrors mission_unlocked() in SQL. */
  const lockedReason = (m: MissionRow): string | null => {
    if (m.unlock_after_mission_id && !mySubmissionByMission.has(m.unlock_after_mission_id)) {
      return `Complete "${titleOf(m.unlock_after_mission_id)}" first`;
    }
    if (m.unlock_at_points != null && myTotal < m.unlock_at_points) return `Reach ${m.unlock_at_points} pts to unlock`;
    return null;
  };
  const [tab, setTab] = useState<"remaining" | "completed">("remaining");
  const [open, setOpen] = useState<MissionRow | null>(null);
  // Remembered on this phone. Applies to both tabs.
  const [byPoints, setByPoints] = useLocalFlag("scav:missions-by-points");

  const { remaining, completed, points } = useMemo(() => {
    const remaining: MissionRow[] = [];
    const completed: MissionRow[] = [];
    let points = 0;
    for (const m of missions) {
      const s = mySubmissionByMission.get(m.id);
      if (s) {
        completed.push(m);
        points += s.points_awarded;
      } else remaining.push(m);
    }
    return { remaining, completed, points };
  }, [missions, mySubmissionByMission]);

  const list = useMemo(() => {
    const shown = tab === "remaining" ? remaining : completed;
    return byPoints ? sortByPointsDesc(shown) : shown;
  }, [tab, remaining, completed, byPoints]);

  return (
    <main className="flex flex-1 flex-col">
      {event.cover_url && (
        <div className="relative h-28 overflow-hidden bg-navy sm:h-36">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={event.cover_url} alt="" className="h-full w-full object-cover opacity-80" />
          <div className="absolute inset-0 bg-gradient-to-t from-navy/80 to-transparent" />
          <p className="absolute bottom-3 left-4 right-4 truncate text-xl font-bold text-white">{event.name}</p>
        </div>
      )}

      <InstallPrompt />

      <section className="mx-4 mt-3 flex items-center gap-4 rounded-md bg-navy p-4 text-white" aria-label="Your team's score">
        <ProgressRing value={completed.length} total={missions.length}>
          <span className="text-xl font-black tabular-nums">
            {completed.length}
            <span className="text-sm font-bold text-white/70">/{missions.length}</span>
          </span>
          <span className="mt-0.5 text-[10px] font-bold uppercase tracking-wider text-white/70">done</span>
        </ProgressRing>
        <div className="min-w-0 flex-1">
          <p className="truncate text-xs font-bold uppercase tracking-wider text-white/70">Team {team.name}</p>
          <p className="text-4xl font-black leading-tight">
            <CountUp value={lb.data ? myTotal : points} /> <span className="text-base font-bold text-white/80">pts</span>
          </p>
          {rank > 0 && (
            <p className="text-sm text-white/90">
              Ranked <span className="font-bold">#{rank}</span> of {teams.length}
            </p>
          )}
        </div>
      </section>

      <div className="flex gap-2 px-4 pt-3">
        {(["remaining", "completed"] as const).map((t) => (
          <button
            key={t}
            onClick={() => setTab(t)}
            className={cx(
              "flex-1 rounded-md py-2 text-sm font-bold",
              tab === t ? "bg-brand-600 text-white" : "bg-white text-zinc-600 ring-1 ring-zinc-200",
            )}
          >
            {t === "remaining" ? `Remaining (${remaining.length})` : `Completed (${completed.length})`}
          </button>
        ))}
      </div>

      {list.length > 1 && (
        <div className="flex items-center justify-end gap-2 px-4 pt-3 text-sm">
          <span className="text-zinc-500">Sort</span>
          <div className="flex overflow-hidden rounded-md ring-1 ring-zinc-300" role="group" aria-label="Mission order">
            {(
              [
                [false, "Default order"],
                [true, "Most points"],
              ] as const
            ).map(([value, label]) => (
              <button
                key={label}
                onClick={() => setByPoints(value)}
                aria-pressed={byPoints === value}
                className={cx("px-3 py-1.5 font-semibold", byPoints === value ? "bg-navy text-white" : "bg-white text-zinc-600")}
              >
                {label}
              </button>
            ))}
          </div>
        </div>
      )}

      {list.length === 0 ? (
        <Empty
          art={tab === "remaining" ? "trophy" : "missions"}
          title={tab === "remaining" ? "All done!" : "Nothing yet"}
          body={tab === "remaining" ? "Your team has completed every mission." : "Complete a mission and it shows up here."}
        />
      ) : (
        <ul className="grid grid-cols-1 gap-3 p-4 md:grid-cols-2">
          {list.map((m) => {
            const s = mySubmissionByMission.get(m.id);
            const locked = s ? null : lockedReason(m);
            return (
              <li key={m.id} className={cx("min-w-0", locked && "opacity-80")}>
                <button
                  onClick={() => setOpen(m)}
                  className="flex h-full w-full min-w-0 flex-col overflow-hidden rounded-md bg-white text-left shadow-sm ring-1 ring-zinc-300 active:bg-zinc-50"
                >
                  {m.cover_url && (
                    <span className="relative block aspect-[16/9] w-full shrink-0 overflow-hidden bg-zinc-100">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src={m.cover_url} alt="" loading="lazy" className="h-full w-full object-cover" />
                      {locked && (
                        <span className="absolute inset-0 flex items-center justify-center bg-navy/60 text-white">
                          <LockIcon className="h-8 w-8" />
                        </span>
                      )}
                    </span>
                  )}
                  <span className="flex w-full min-w-0 flex-1 items-start gap-3 p-4">
                    <TypeIcon type={m.type} />
                    <span className="min-w-0 flex-1">
                      <span className="line-clamp-2 block wrap-anywhere font-semibold">{m.title}</span>
                      <span className="mt-0.5 line-clamp-2 block wrap-anywhere text-sm text-zinc-500">{m.description}</span>
                      <span className="mt-1.5 block text-xs font-semibold text-brand-700">{howTo(m)}</span>
                    </span>
                    <span className="flex shrink-0 flex-col items-end gap-1">
                      {s ? (
                        <Badge tone={s.status === "approved" ? "green" : "amber"}>
                          {s.status === "approved" ? `+${s.points_awarded}` : "Pending"}
                        </Badge>
                      ) : locked ? (
                        <Badge>{m.points} pts</Badge>
                      ) : (
                        <PointsChip>{m.points} pts</PointsChip>
                      )}
                      {m.needs_approval && !s && !locked && <span className="text-[10px] text-zinc-400">host reviews</span>}
                    </span>
                  </span>
                  {locked && (
                    <span className="flex w-full min-w-0 items-center gap-1.5 border-t border-zinc-200 bg-zinc-50 px-4 py-2 text-xs font-semibold text-zinc-600">
                      <LockIcon className="h-3.5 w-3.5 shrink-0" /> <span className="min-w-0 wrap-anywhere">{locked}</span>
                    </span>
                  )}
                </button>
              </li>
            );
          })}
        </ul>
      )}

      <MissionSheet mission={open} onClose={() => setOpen(null)} canSubmit={isOpen} lockedReason={open ? lockedReason(open) : null} />
    </main>
  );
}

function TypeIcon({ type }: { type: MissionRow["type"] }) {
  const Icon = typeIcon[type];
  return (
    <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-md bg-brand-50 text-brand-600">
      <Icon className="h-5 w-5" />
    </span>
  );
}
