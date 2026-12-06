"use client";

import { MegaphoneIcon, XIcon } from "@/components/icons";
import { useState, useSyncExternalStore } from "react";
import { timeAgo } from "@/lib/format";
import type { BroadcastRow } from "@/lib/types";
import { Empty } from "./ui";

const KEY = "scav:dismissed-broadcast";
const noop = () => () => {};
const readDismissed = () => (typeof window === "undefined" ? null : localStorage.getItem(KEY));

/** Newest host message, shown under the header until dismissed on this phone. */
export function BroadcastBanner({ broadcasts }: { broadcasts: BroadcastRow[] }) {
  const dismissed = useSyncExternalStore(noop, readDismissed, () => null);
  const [mountedAt] = useState(() => Date.now());
  const latest = broadcasts[0];
  if (!latest || latest.id === dismissed) return null;
  // Only shout about messages from the last two hours.
  if (mountedAt - new Date(latest.created_at).getTime() > 2 * 60 * 60 * 1000) return null;
  return (
    <div className="flex items-start gap-2 bg-brand-50 px-4 py-2 text-sm text-brand-900">
      <MegaphoneIcon className="mt-0.5 h-4 w-4 shrink-0 text-brand-600" />
      <p className="flex-1 whitespace-pre-wrap">{latest.message}</p>
      <button
        className="shrink-0 text-brand-500"
        aria-label="Dismiss"
        onClick={() => {
          localStorage.setItem(KEY, latest.id);
          // Nudge useSyncExternalStore subscribers (same tab) by dispatching storage.
          window.dispatchEvent(new StorageEvent("storage", { key: KEY }));
        }}
      >
        <XIcon className="h-4 w-4" />
      </button>
    </div>
  );
}

export function BroadcastList({ broadcasts }: { broadcasts: BroadcastRow[] }) {
  if (broadcasts.length === 0) return <Empty art="chat" title="No messages yet" body="Announcements from the host show up here." />;
  return (
    <ul className="space-y-2">
      {broadcasts.map((b) => (
        <li key={b.id} className="rounded-md bg-white p-3 shadow-sm ring-1 ring-zinc-300">
          <p className="whitespace-pre-wrap text-sm">{b.message}</p>
          <p className="mt-1 text-xs text-zinc-400">{timeAgo(b.created_at)}</p>
        </li>
      ))}
    </ul>
  );
}
