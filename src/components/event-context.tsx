"use client";

import { createContext, useContext, useEffect } from "react";
import { useQuery, useQueryClient, type QueryClient } from "@tanstack/react-query";
import type { SupabaseClient } from "@supabase/supabase-js";
import { useIdentity, type Identity } from "@/lib/supabase/client";
import type {
  BroadcastRow,
  CommentRow,
  LikeRow,
  EventRow,
  LeaderboardRow,
  MissionRow,
  OverrideRequestRow,
  PlayerRow,
  ReactionRow,
  SubmissionRow,
  TeamRow,
} from "@/lib/types";

// ───────────────────────── queries ─────────────────────────

export const keys = {
  event: (id: string) => ["event", id] as const,
  player: (id: string, uid: string | null) => ["player", id, uid] as const,
  teams: (id: string) => ["teams", id] as const,
  missions: (id: string) => ["missions", id] as const,
  submissions: (id: string) => ["submissions", id] as const,
  leaderboard: (id: string) => ["leaderboard", id] as const,
  players: (id: string) => ["players", id] as const,
  broadcasts: (id: string) => ["broadcasts", id] as const,
  likes: (id: string) => ["likes", id] as const,
  comments: (id: string) => ["comments", id] as const,
  reactions: (id: string) => ["reactions", id] as const,
  overrides: (id: string) => ["overrides", id] as const,
};

export function useEvent(eventId: string) {
  const supabase = useSupabaseReady();
  return useQuery({
    queryKey: keys.event(eventId),
    enabled: !!supabase,
    queryFn: async () => {
      const { data, error } = await supabase!.from("events").select("*").eq("id", eventId).maybeSingle();
      if (error) throw error;
      return data as EventRow | null;
    },
    refetchInterval: 30_000,
  });
}

export function useMyPlayer(eventId: string) {
  const id = useIdentity();
  return useQuery({
    queryKey: keys.player(eventId, id.uid),
    enabled: id.kind !== "loading",
    queryFn: async () => {
      if (!id.uid) return null;
      const { data, error } = await id.supabase
        .from("players")
        .select("*")
        .eq("event_id", eventId)
        .eq("user_id", id.uid)
        .maybeSingle();
      if (error) throw error;
      return data as PlayerRow | null;
    },
  });
}

// Explicit columns: password_hash is not readable by players or hosts, so select("*") is refused.
const TEAM_COLUMNS = "id, event_id, name, colour, created_at";

export function useTeams(eventId: string) {
  const supabase = useSupabaseReady();
  return useQuery({
    queryKey: keys.teams(eventId),
    enabled: !!supabase,
    queryFn: async () => {
      const { data, error } = await supabase!.from("teams").select(TEAM_COLUMNS).eq("event_id", eventId).order("name");
      if (error) throw error;
      return data as TeamRow[];
    },
  });
}

export function useMissions(eventId: string) {
  const supabase = useSupabaseReady();
  return useQuery({
    queryKey: keys.missions(eventId),
    enabled: !!supabase,
    queryFn: async () => {
      const { data, error } = await supabase!
        .from("missions")
        .select("*")
        .eq("event_id", eventId)
        .order("sort_order")
        .order("created_at");
      if (error) throw error;
      return data as MissionRow[];
    },
    refetchInterval: 30_000,
  });
}

export function useSubmissions(eventId: string) {
  const supabase = useSupabaseReady();
  return useQuery({
    queryKey: keys.submissions(eventId),
    enabled: !!supabase,
    queryFn: async () => {
      const { data, error } = await supabase!
        .from("submissions")
        .select("*")
        .eq("event_id", eventId)
        .order("created_at", { ascending: false })
        .limit(1000);
      if (error) throw error;
      return data as SubmissionRow[];
    },
    refetchInterval: 15_000, // polling fallback if Realtime drops
  });
}

export function useLeaderboard(eventId: string) {
  const supabase = useSupabaseReady();
  return useQuery({
    queryKey: keys.leaderboard(eventId),
    enabled: !!supabase,
    queryFn: async () => {
      const { data, error } = await supabase!
        .from("leaderboard")
        .select("*")
        .eq("event_id", eventId)
        .order("total", { ascending: false })
        .order("last_submission_at", { ascending: true, nullsFirst: false });
      if (error) throw error;
      return data as LeaderboardRow[];
    },
    refetchInterval: 15_000,
  });
}

export function usePlayers(eventId: string) {
  const supabase = useSupabaseReady();
  return useQuery({
    queryKey: keys.players(eventId),
    enabled: !!supabase,
    queryFn: async () => {
      const { data, error } = await supabase!.from("players").select("*").eq("event_id", eventId).order("joined_at");
      if (error) throw error;
      return data as PlayerRow[];
    },
  });
}

export function useBroadcasts(eventId: string) {
  const supabase = useSupabaseReady();
  return useQuery({
    queryKey: keys.broadcasts(eventId),
    enabled: !!supabase,
    queryFn: async () => {
      const { data, error } = await supabase!
        .from("broadcasts")
        .select("*")
        .eq("event_id", eventId)
        .order("created_at", { ascending: false })
        .limit(50);
      if (error) throw error;
      return data as BroadcastRow[];
    },
    refetchInterval: 30_000,
  });
}

export function useLikes(eventId: string) {
  const supabase = useSupabaseReady();
  return useQuery({
    queryKey: keys.likes(eventId),
    enabled: !!supabase,
    queryFn: async () => {
      const { data, error } = await supabase!.from("likes").select("*").eq("event_id", eventId).limit(5000);
      if (error) throw error;
      return data as LikeRow[];
    },
    refetchInterval: 30_000,
  });
}

export function useComments(eventId: string) {
  const supabase = useSupabaseReady();
  return useQuery({
    queryKey: keys.comments(eventId),
    enabled: !!supabase,
    queryFn: async () => {
      const { data, error } = await supabase!
        .from("comments")
        .select("*")
        .eq("event_id", eventId)
        .order("created_at")
        .limit(5000);
      if (error) throw error;
      return data as CommentRow[];
    },
    refetchInterval: 30_000,
  });
}

/** Emoji reactions. Empty (not an error) until the reactions migration has been run. */
export function useReactions(eventId: string) {
  const supabase = useSupabaseReady();
  return useQuery({
    queryKey: keys.reactions(eventId),
    enabled: !!supabase,
    queryFn: async () => {
      const { data, error } = await supabase!.from("reactions").select("*").eq("event_id", eventId).limit(10000);
      if (error) {
        console.warn("[scav] reactions unavailable:", error.message);
        return [] as ReactionRow[];
      }
      return data as ReactionRow[];
    },
    refetchInterval: 30_000,
  });
}

/** Replace requests: a player sees their team's, a host sees all. Empty until the migration has run. */
export function useOverrideRequests(eventId: string) {
  const supabase = useSupabaseReady();
  return useQuery({
    queryKey: keys.overrides(eventId),
    enabled: !!supabase,
    queryFn: async () => {
      const { data, error } = await supabase!
        .from("override_requests")
        .select("*")
        .eq("event_id", eventId)
        .order("created_at", { ascending: false })
        .limit(500);
      if (error) {
        console.warn("[scav] replace requests unavailable:", error.message);
        return [] as OverrideRequestRow[];
      }
      return data as OverrideRequestRow[];
    },
    refetchInterval: 30_000,
  });
}

function useSupabaseReady(): SupabaseClient | null {
  const id = useIdentity();
  return id.kind === "loading" || id.kind === "none" ? null : id.supabase;
}

// ───────────────────────── realtime ─────────────────────────

export function invalidateEvent(qc: QueryClient, eventId: string) {
  qc.invalidateQueries({ queryKey: keys.submissions(eventId) });
  qc.invalidateQueries({ queryKey: keys.leaderboard(eventId) });
}

/**
 * New submissions and point changes push through Supabase Realtime, so the
 * feed, leaderboard and mission list update within a second or two.
 * The queries above also poll every 15 s as a fallback.
 */
export function useEventRealtime(eventId: string, identity: Identity) {
  const qc = useQueryClient();
  const { supabase, kind, getAccessToken } = identity;

  useEffect(() => {
    if (kind === "loading" || kind === "none") return;
    let cancelled = false;

    const channel = supabase
      .channel(`event:${eventId}`)
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "submissions", filter: `event_id=eq.${eventId}` },
        () => invalidateEvent(qc, eventId),
      )
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "point_adjustments", filter: `event_id=eq.${eventId}` },
        () => invalidateEvent(qc, eventId),
      )
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "missions", filter: `event_id=eq.${eventId}` },
        () => qc.invalidateQueries({ queryKey: keys.missions(eventId) }),
      )
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "likes", filter: `event_id=eq.${eventId}` },
        () => qc.invalidateQueries({ queryKey: keys.likes(eventId) }),
      )
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "comments", filter: `event_id=eq.${eventId}` },
        () => qc.invalidateQueries({ queryKey: keys.comments(eventId) }),
      )
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "reactions", filter: `event_id=eq.${eventId}` },
        () => qc.invalidateQueries({ queryKey: keys.reactions(eventId) }),
      )
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "override_requests", filter: `event_id=eq.${eventId}` },
        () => qc.invalidateQueries({ queryKey: keys.overrides(eventId) }),
      )
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "players", filter: `event_id=eq.${eventId}` },
        () => qc.invalidateQueries({ queryKey: keys.players(eventId) }),
      )
      .on(
        "postgres_changes",
        { event: "INSERT", schema: "public", table: "broadcasts", filter: `event_id=eq.${eventId}` },
        () => qc.invalidateQueries({ queryKey: keys.broadcasts(eventId) }),
      )
      .on(
        "postgres_changes",
        { event: "UPDATE", schema: "public", table: "events", filter: `id=eq.${eventId}` },
        () => qc.invalidateQueries({ queryKey: keys.event(eventId) }),
      );

    // Realtime needs the user's token for RLS on postgres_changes.
    getAccessToken().then((token) => {
      if (cancelled) return;
      if (token) supabase.realtime.setAuth(token);
      channel.subscribe();
    });

    return () => {
      cancelled = true;
      supabase.removeChannel(channel);
    };
  }, [eventId, supabase, kind, getAccessToken, qc]);
}

// ───────────────────────── context ─────────────────────────

export interface EventContextValue {
  identity: Identity;
  event: EventRow;
  player: PlayerRow;
  team: TeamRow;
  teams: TeamRow[];
  missions: MissionRow[];
  submissions: SubmissionRow[];
  broadcasts: BroadcastRow[];
  likes: LikeRow[];
  comments: CommentRow[];
  reactions: ReactionRow[];
  /** This team's replace requests. */
  overrides: OverrideRequestRow[];
  /** Everyone in the event, for names on comments. */
  players: PlayerRow[];
  /** Live (non-rejected) submission by this player's team, per mission. */
  mySubmissionByMission: Map<string, SubmissionRow>;
  /** Is the event open for submissions right now? */
  isOpen: boolean;
}

const EventContext = createContext<EventContextValue | null>(null);
export const EventProvider = EventContext.Provider;

export function useEventContext(): EventContextValue {
  const v = useContext(EventContext);
  if (!v) throw new Error("useEventContext outside EventProvider");
  return v;
}

export function eventIsOpen(e: EventRow, now = Date.now()): boolean {
  if (e.status !== "live") return false;
  if (e.starts_at && now < new Date(e.starts_at).getTime()) return false;
  if (e.ends_at && now >= new Date(e.ends_at).getTime()) return false;
  return true;
}
