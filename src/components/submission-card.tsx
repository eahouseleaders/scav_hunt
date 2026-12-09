"use client";

import { useEffect, useRef, useState } from "react";
import { timeAgo, pts } from "@/lib/format";
import type { MissionRow, PlayerRow, SubmissionRow, TeamRow } from "@/lib/types";
import { Avatar } from "./avatar";
import { SignedImage } from "./media";
import { Badge, TeamDot, cx } from "./ui";
import { CommentIcon, HeartIcon, PlayIcon } from "./icons";

export function statusBadge(s: SubmissionRow) {
  if (s.status === "approved") return <Badge tone="green">+{s.points_awarded}</Badge>;
  if (s.status === "pending") return <Badge tone="amber">Awaiting review</Badge>;
  return <Badge tone="red">Rejected</Badge>;
}

export function SubmissionCard({
  submission: s,
  mission,
  team,
  author,
  urls,
  onOpen,
  highlight,
  onDoubleTap,
  children,
}: {
  submission: SubmissionRow;
  mission?: MissionRow;
  team?: TeamRow;
  /** Who posted it; shows their picture and name in the header. */
  author?: PlayerRow;
  urls?: Record<string, string>;
  onOpen?: (s: SubmissionRow) => void;
  highlight?: boolean;
  /** Double-tapping the photo or answer calls this (like). A single tap still opens the media. */
  onDoubleTap?: () => void;
  children?: React.ReactNode;
}) {
  const [pop, setPop] = useState(0);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => {
    if (timer.current) clearTimeout(timer.current);
  }, []);

  // With double-tap on, a single tap waits a moment to see whether a second one follows.
  const tap = (open?: () => void) => {
    if (!onDoubleTap) return open?.();
    if (timer.current) {
      clearTimeout(timer.current);
      timer.current = null;
      setPop((n) => n + 1);
      onDoubleTap();
    } else {
      timer.current = setTimeout(() => {
        timer.current = null;
        open?.();
      }, 280);
    }
  };

  return (
    <article className={cx("min-w-0 overflow-hidden rounded-md bg-white shadow-sm ring-1", highlight ? "ring-brand-300" : "ring-zinc-300")}>
      <header className="flex min-w-0 items-center gap-2 px-3 py-2">
        {author ? (
          <>
            <Avatar player={author} className="h-8 w-8 text-sm" />
            <span className="min-w-0 leading-tight">
              <span className="block truncate text-sm font-semibold">{author.display_name}</span>
              <span className="flex items-center gap-1 truncate text-xs text-zinc-500">
                {team && <TeamDot colour={team.colour} />}
                {team?.name ?? "Team"}
              </span>
            </span>
          </>
        ) : (
          <>
            {team && <TeamDot colour={team.colour} />}
            <span className="min-w-0 truncate text-sm font-semibold">{team?.name ?? "Team"}</span>
          </>
        )}
        <span className="ml-auto shrink-0 text-xs text-zinc-400">{timeAgo(s.created_at)}</span>
      </header>

      {s.media_type ? (
        <button className="relative block w-full bg-zinc-100" onClick={() => tap(() => onOpen?.(s))}>
          <SignedImage path={s.thumb_path} alt={mission?.title ?? ""} urls={urls} className="aspect-square w-full object-cover" />
          {s.media_type === "video" && (
            <span className="absolute inset-0 flex items-center justify-center">
              <span className="inline-flex items-center gap-2 rounded-full bg-black/60 px-4 py-2 text-white">
                <PlayIcon className="h-4 w-4" /> {s.duration_s ? `${Math.round(s.duration_s)} s` : "Play"}
              </span>
            </span>
          )}
          {pop > 0 && (
            <span key={pop} className="pointer-events-none absolute inset-0 flex items-center justify-center">
              <HeartIcon filled className="heart-pop h-24 w-24 text-white drop-shadow-lg" />
            </span>
          )}
        </button>
      ) : (
        <div className="relative px-3 pb-1 text-zinc-700" onClick={() => tap()}>
          <span className="text-xs uppercase tracking-wide text-zinc-400">Answer</span>
          <p className="font-medium wrap-anywhere">{s.text_answer}</p>
          {pop > 0 && (
            <span key={pop} className="pointer-events-none absolute inset-0 flex items-center justify-center">
              <HeartIcon filled className="heart-pop h-16 w-16 text-brand-600" />
            </span>
          )}
        </div>
      )}

      <footer className="flex items-center gap-2 px-3 py-2">
        <span className="min-w-0 truncate text-sm">{mission?.title ?? "Mission"}</span>
        <span className="ml-auto shrink-0">{statusBadge(s)}</span>
        {mission && s.status !== "approved" && <span className="text-xs text-zinc-400">{pts(mission.points)}</span>}
      </footer>
      {s.host_comment && <p className="flex items-start gap-2 border-t border-zinc-100 px-3 py-2 text-sm text-zinc-600">
          <CommentIcon className="mt-0.5 h-4 w-4 shrink-0 text-brand-600" /> <span className="min-w-0 wrap-anywhere">{s.host_comment}</span>
        </p>}
      {children}
    </article>
  );
}
