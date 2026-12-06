"use client";

import { timeAgo, pts } from "@/lib/format";
import type { MissionRow, SubmissionRow, TeamRow } from "@/lib/types";
import { SignedImage } from "./media";
import { Badge, TeamDot, cx } from "./ui";

export function statusBadge(s: SubmissionRow) {
  if (s.status === "approved") return <Badge tone="green">+{s.points_awarded}</Badge>;
  if (s.status === "pending") return <Badge tone="amber">Awaiting review</Badge>;
  return <Badge tone="red">Rejected</Badge>;
}

export function SubmissionCard({
  submission: s,
  mission,
  team,
  urls,
  onOpen,
  highlight,
  children,
}: {
  submission: SubmissionRow;
  mission?: MissionRow;
  team?: TeamRow;
  urls?: Record<string, string>;
  onOpen?: (s: SubmissionRow) => void;
  highlight?: boolean;
  children?: React.ReactNode;
}) {
  return (
    <article className={cx("overflow-hidden rounded-none bg-white shadow-sm ring-1", highlight ? "ring-brand-300" : "ring-zinc-300")}>
      <header className="flex items-center gap-2 px-3 py-2">
        {team && <TeamDot colour={team.colour} />}
        <span className="truncate text-sm font-semibold">{team?.name ?? "Team"}</span>
        <span className="ml-auto shrink-0 text-xs text-zinc-400">{timeAgo(s.created_at)}</span>
      </header>

      {s.media_type ? (
        <button className="relative block w-full bg-zinc-100" onClick={() => onOpen?.(s)}>
          <SignedImage path={s.thumb_path} alt={mission?.title ?? ""} urls={urls} className="aspect-square w-full object-cover" />
          {s.media_type === "video" && (
            <span className="absolute inset-0 flex items-center justify-center">
              <span className="rounded-full bg-black/60 px-4 py-2 text-white">▶ {s.duration_s ? `${Math.round(s.duration_s)} s` : "Play"}</span>
            </span>
          )}
        </button>
      ) : (
        <div className="px-3 pb-1 text-zinc-700">
          <span className="text-xs uppercase tracking-wide text-zinc-400">Answer</span>
          <p className="font-medium">{s.text_answer}</p>
        </div>
      )}

      <footer className="flex items-center gap-2 px-3 py-2">
        <span className="truncate text-sm">{mission?.title ?? "Mission"}</span>
        <span className="ml-auto shrink-0">{statusBadge(s)}</span>
        {mission && s.status !== "approved" && <span className="text-xs text-zinc-400">{pts(mission.points)}</span>}
      </footer>
      {s.host_comment && <p className="border-t border-zinc-100 px-3 py-2 text-sm text-zinc-600">💬 {s.host_comment}</p>}
      {children}
    </article>
  );
}
