"use client";

import { keepPreviousData, useQuery } from "@tanstack/react-query";
import type { SupabaseClient } from "@supabase/supabase-js";
import { useIdentity } from "./client";

export const BUCKET = "submissions";
const SIGNED_URL_TTL_S = 60 * 60;

/** Storage path for a new submission's media. */
export function mediaPath(eventId: string, teamId: string, id: string, ext: "jpg" | "mp4" | "webm") {
  return `events/${eventId}/${teamId}/${id}.${ext}`;
}
export function thumbPath(eventId: string, teamId: string, id: string) {
  return `events/${eventId}/${teamId}/${id}_thumb.jpg`;
}

export async function signUrls(supabase: SupabaseClient, paths: string[]) {
  const unique = Array.from(new Set(paths.filter(Boolean)));
  if (unique.length === 0) return {} as Record<string, string>;
  const { data, error } = await supabase.storage.from(BUCKET).createSignedUrls(unique, SIGNED_URL_TTL_S);
  if (error) throw error;
  const map: Record<string, string> = {};
  for (const row of data) if (row.signedUrl && row.path) map[row.path] = row.signedUrl;
  return map;
}

/**
 * Batch-signs a list of storage paths; cached for ~50 min.
 * Waits for the identity to resolve (signing needs the player's own credentials) and keeps
 * the previous map while a longer list is being signed, so existing thumbnails don't flash.
 */
export function useSignedUrls(paths: (string | null | undefined)[]) {
  const { kind, uid, supabase } = useIdentity();
  const clean = paths.filter((p): p is string => !!p).sort();
  return useQuery({
    queryKey: ["signed-urls", uid, clean],
    queryFn: () => signUrls(supabase, clean),
    enabled: clean.length > 0 && (kind === "clerk" || kind === "guest"),
    placeholderData: keepPreviousData,
    retry: 2,
    staleTime: 50 * 60 * 1000,
    gcTime: 60 * 60 * 1000,
  });
}

export async function removeFiles(supabase: SupabaseClient, paths: (string | null)[]) {
  const clean = paths.filter((p): p is string => !!p);
  if (clean.length) await supabase.storage.from(BUCKET).remove(clean);
}
