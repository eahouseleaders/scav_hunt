"use client";

import type { SupabaseClient } from "@supabase/supabase-js";
import type { Identity } from "@/lib/supabase/client";
import { removeFiles } from "@/lib/supabase/storage";
import { uploadResumable, uploadSmall } from "./upload";
import { isUniqueViolation, UserError } from "@/lib/format";
import type { MediaType } from "@/lib/types";

/**
 * Pending uploads live in IndexedDB so a submission survives a closed tab,
 * a dead battery or a lost signal. Flow:
 *   compress → enqueue → upload + insert → dequeue
 * If the upload fails for a network reason the item stays queued and the
 * app retries when it's back online (see useUploadQueue).
 */

export interface QueuedUpload {
  id: string;
  eventId: string;
  missionId: string;
  missionTitle: string;
  teamId: string;
  mediaType: MediaType;
  mainPath: string;
  thumbPath: string;
  full: Blob;
  thumb: Blob;
  contentType: string;
  durationS: number | null;
  createdAt: number;
  attempts: number;
}

const DB = "scav-uploads";
const STORE = "pending";

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB, 1);
    req.onupgradeneeded = () => req.result.createObjectStore(STORE, { keyPath: "id" });
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

function tx<T>(mode: IDBTransactionMode, run: (store: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  return openDb().then(
    (db) =>
      new Promise<T>((resolve, reject) => {
        const t = db.transaction(STORE, mode);
        const req = run(t.objectStore(STORE));
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => reject(req.error);
        t.oncomplete = () => db.close();
      }),
  );
}

export const queue = {
  add: (item: QueuedUpload) => tx("readwrite", (s) => s.put(item)),
  remove: (id: string) => tx("readwrite", (s) => s.delete(id)),
  list: () => tx<QueuedUpload[]>("readonly", (s) => s.getAll()),
  update: (item: QueuedUpload) => tx("readwrite", (s) => s.put(item)),
};

export function supported(): boolean {
  return typeof indexedDB !== "undefined";
}

/** A failure that's worth retrying later (as opposed to "mission already done"). */
/** HTTP status from a tus DetailedError or a "response code: NNN" message, if any. */
function statusOf(err: unknown): number | null {
  const res = (err as { originalResponse?: { getStatus?: () => number } })?.originalResponse;
  const fromRes = res?.getStatus?.();
  if (typeof fromRes === "number" && fromRes > 0) return fromRes;
  const msg = err instanceof Error ? err.message : String((err as { message?: string })?.message ?? err);
  const m = msg.match(/response code:\s*(\d{3})/i) ?? msg.match(/(4\d\d|5\d\d)/);
  return m ? Number(m[1]) : null;
}

/**
 * Worth retrying later: no signal, a dropped connection, or the server being busy.
 * A 4xx (not allowed, event closed, bad file) will fail the same way every time, so
 * it is reported to the player instead of sitting in the queue.
 */
export function isRetryable(err: unknown): boolean {
  if (typeof navigator !== "undefined" && !navigator.onLine) return true;
  const status = statusOf(err);
  if (status !== null) return status === 408 || status === 429 || status >= 500;
  const msg = err instanceof Error ? err.message : String((err as { message?: string })?.message ?? err);
  return /failed to fetch|network|timeout|timed out|socket|ECONN|load failed/i.test(msg);
}

export class MissionTakenError extends Error {
  constructor() {
    super("A teammate just completed this mission. See it in the feed!");
  }
}

/**
 * Upload both files and insert the submission row.
 * Throws MissionTakenError when the unique index fires (files are cleaned up).
 */
export async function performUpload(
  identity: Identity,
  item: QueuedUpload,
  onProgress?: (pct: number) => void,
): Promise<void> {
  const { supabase, getAccessToken } = identity;
  try {
    await uploadSmall(supabase, item.thumbPath, item.thumb, "image/jpeg");
    if (item.mediaType === "photo") {
      await uploadSmall(supabase, item.mainPath, item.full, item.contentType);
    } else {
      const token = await getAccessToken();
      if (!token) throw new UserError("Not signed in");
      await uploadResumable(token, item.mainPath, item.full, item.contentType, { onProgress });
    }
    await insertRow(supabase, item);
  } catch (err) {
    if (!isRetryable(err)) await removeFiles(supabase, [item.mainPath, item.thumbPath]).catch(() => {});
    throw err;
  }
}

async function insertRow(supabase: SupabaseClient, item: QueuedUpload) {
  const { error } = await supabase.from("submissions").insert({
    event_id: item.eventId,
    mission_id: item.missionId,
    team_id: item.teamId,
    media_type: item.mediaType,
    media_path: item.mainPath,
    thumb_path: item.thumbPath,
    duration_s: item.durationS,
    bytes: item.full.size,
  });
  if (error) {
    if (isUniqueViolation(error)) throw new MissionTakenError();
    throw error;
  }
}
