"use client";

import { useState } from "react";
import type { PlayerRow } from "@/lib/types";
import { cx } from "./ui";

/** A player's profile picture, or their initial on EA red when they haven't set one. */
export function Avatar({
  player,
  url,
  name,
  className,
}: {
  player?: Pick<PlayerRow, "display_name" | "avatar_url"> | null;
  /** Overrides player.avatar_url (e.g. a picture that's still uploading). */
  url?: string | null;
  name?: string;
  className?: string;
}) {
  const src = url ?? player?.avatar_url ?? null;
  const label = name ?? player?.display_name ?? "";
  const [failed, setFailed] = useState<string | null>(null);
  const showImage = src && failed !== src;
  return (
    <span
      className={cx(
        "flex shrink-0 items-center justify-center overflow-hidden rounded-full bg-brand-100 font-bold text-brand-700",
        // Default size only when the caller doesn't set one (cx doesn't merge Tailwind classes).
        !/(^|\s)h-/.test(className ?? "") && "h-10 w-10",
        className,
      )}
      aria-hidden
    >
      {showImage ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={src} alt="" className="h-full w-full object-cover" onError={() => setFailed(src)} />
      ) : (
        (label.trim().slice(0, 1) || "?").toUpperCase()
      )}
    </span>
  );
}
