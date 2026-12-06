"use client";

import { WifiOffIcon } from "@/components/icons";
import { useCallback, useEffect, useRef, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { invalidateEvent } from "@/components/event-context";
import type { Identity } from "@/lib/supabase/client";
import { isRetryable, performUpload, queue, supported, type QueuedUpload } from "@/lib/media/queue";
import { Spinner } from "./ui";

const MAX_ATTEMPTS = 20;
const MAX_AGE_MS = 24 * 60 * 60 * 1000;

/**
 * Drains the IndexedDB upload queue for this event: on mount, when the phone
 * comes back online, and every 30 s while anything is pending.
 */
export function useUploadQueue(eventId: string, identity: Identity) {
  const qc = useQueryClient();
  const [pending, setPending] = useState<QueuedUpload[]>([]);
  const [active, setActive] = useState<{ id: string; pct: number } | null>(null);
  const draining = useRef(false);

  const refreshList = useCallback(async () => {
    if (!supported()) return [];
    const all = (await queue.list().catch(() => [])).filter((i) => i.eventId === eventId);
    setPending(all);
    return all;
  }, [eventId]);

  const drain = useCallback(async () => {
    if (draining.current || identity.kind === "loading" || identity.kind === "none") return;
    if (typeof navigator !== "undefined" && !navigator.onLine) return;
    draining.current = true;
    try {
      const items = await refreshList();
      for (const item of items) {
        if (Date.now() - item.createdAt > MAX_AGE_MS || item.attempts >= MAX_ATTEMPTS) {
          await queue.remove(item.id).catch(() => {});
          continue;
        }
        setActive({ id: item.id, pct: 0 });
        try {
          await performUpload(identity, item, (pct) => setActive({ id: item.id, pct }));
          await queue.remove(item.id).catch(() => {});
          invalidateEvent(qc, eventId);
        } catch (err) {
          if (isRetryable(err)) {
            await queue.update({ ...item, attempts: item.attempts + 1 }).catch(() => {});
            break; // still offline-ish; try the rest later
          }
          await queue.remove(item.id).catch(() => {}); // mission taken, rejected, etc.
        }
      }
    } finally {
      setActive(null);
      draining.current = false;
      await refreshList();
    }
  }, [identity, eventId, qc, refreshList]);

  useEffect(() => {
    drain();
    const onOnline = () => drain();
    window.addEventListener("online", onOnline);
    const t = setInterval(() => {
      if (pending.length) drain();
    }, 30_000);
    return () => {
      window.removeEventListener("online", onOnline);
      clearInterval(t);
    };
  }, [drain, pending.length]);

  return { pending, active, retry: drain };
}

export function UploadQueueBanner({ pending, active }: { pending: QueuedUpload[]; active: { id: string; pct: number } | null }) {
  if (pending.length === 0) return null;
  const item = pending.find((p) => p.id === active?.id) ?? pending[0];
  return (
    <div className="flex items-center gap-2 bg-amber-100 px-4 py-1.5 text-sm text-amber-900">
      {active ? <Spinner className="h-4 w-4" /> : <WifiOffIcon className="h-4 w-4 shrink-0" />}
      <span className="truncate">
        {active
          ? `Uploading "${item.missionTitle}"… ${active.pct}%`
          : `${pending.length} submission${pending.length > 1 ? "s" : ""} saved; will upload when you're back online`}
      </span>
    </div>
  );
}
