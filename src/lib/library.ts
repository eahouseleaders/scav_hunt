"use client";

import { useQuery } from "@tanstack/react-query";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Identity } from "@/lib/supabase/client";
import type { EventRow, MissionRow, MissionTemplateRow } from "@/lib/types";
import { copyCover, removeCover } from "@/lib/media/cover";
import { UserError } from "@/lib/format";

export const libraryKey = ["mission-library"] as const;

/** Every mission saved to the shared library, newest first. */
export function useLibrary(identity: Identity) {
  return useQuery({
    queryKey: libraryKey,
    enabled: identity.kind === "clerk",
    queryFn: async () => {
      const { data, error } = await identity.supabase
        .from("mission_templates")
        .select("*")
        .order("created_at", { ascending: false })
        .limit(1000);
      if (error) {
        if (/mission_templates/.test(error.message)) {
          throw new UserError(
            "The mission library isn't set up yet. Run supabase/migrations/20261212000000_mission_library.sql in the Supabase SQL Editor.",
          );
        }
        throw error;
      }
      return data as MissionTemplateRow[];
    },
  });
}

/**
 * Save missions to the library. A mission saved before is updated in place
 * (one template per source mission). Text answers and the cover come too;
 * the cover is copied so the template keeps it if the mission changes.
 * Returns how many were added and updated.
 */
export async function saveToLibrary(
  supabase: SupabaseClient,
  event: EventRow,
  missions: MissionRow[],
): Promise<{ added: number; updated: number }> {
  if (missions.length === 0) return { added: 0, updated: 0 };
  const ids = missions.map((m) => m.id);

  const [{ data: answerRows, error: aErr }, { data: existing, error: eErr }] = await Promise.all([
    supabase.from("mission_answers").select("mission_id, answers").in("mission_id", ids),
    supabase.from("mission_templates").select("id, source_mission_id, cover_url").in("source_mission_id", ids),
  ]);
  if (aErr) throw aErr;
  if (eErr) throw eErr;
  const answersOf = new Map((answerRows ?? []).map((r) => [r.mission_id as string, r.answers as string[]]));
  const templateOf = new Map(
    (existing ?? []).map((t) => [t.source_mission_id as string, t as { id: string; cover_url: string | null }]),
  );

  let added = 0;
  let updated = 0;
  for (const m of missions) {
    const cover = m.cover_url ? await copyCover(supabase, m.cover_url, event.id, "template") : null;
    const row = {
      title: m.title,
      description: m.description,
      type: m.type,
      points: m.points,
      capture_only: m.capture_only,
      needs_approval: m.needs_approval,
      answers: m.type === "text" ? (answersOf.get(m.id) ?? []) : [],
      cover_url: cover,
      source_event_id: event.id,
      source_event_name: event.name,
      source_mission_id: m.id,
    };
    const prev = templateOf.get(m.id);
    const { error } = prev
      ? await supabase.from("mission_templates").update(row).eq("id", prev.id)
      : await supabase.from("mission_templates").insert(row);
    if (error) {
      if (cover) await removeCover(supabase, cover);
      throw error;
    }
    if (prev) {
      updated++;
      if (prev.cover_url) await removeCover(supabase, prev.cover_url);
    } else added++;
  }
  return { added, updated };
}

export async function deleteTemplate(supabase: SupabaseClient, t: MissionTemplateRow) {
  const { error } = await supabase.from("mission_templates").delete().eq("id", t.id);
  if (error) throw error;
  await removeCover(supabase, t.cover_url);
}

/** Group label for the "From event" filter. */
export function sourceLabel(t: MissionTemplateRow): string {
  return t.source_event_name || "Unknown event";
}
