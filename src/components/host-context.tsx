"use client";

import { createContext, useContext } from "react";
import { useQuery } from "@tanstack/react-query";
import type { Identity } from "@/lib/supabase/client";
import type { EventRow, MissionRow, PlayerRow, SubmissionRow, TeamRow } from "@/lib/types";

/** Can this signed-in user host this event? Every host (see useAppHost) can host every event. */
export function useIsHost(eventId: string, identity: Identity) {
  return useQuery({
    queryKey: ["is-host", eventId, identity.uid],
    enabled: identity.kind === "clerk",
    queryFn: async () => {
      const { data, error } = await identity.supabase.rpc("is_host", { p_event_id: eventId });
      if (error) throw error;
      return data === true;
    },
  });
}

/** Has this user unlocked hosting with the host password? */
export function useAppHost(identity: Identity) {
  return useQuery({
    queryKey: ["app-host", identity.uid],
    enabled: identity.kind === "clerk",
    queryFn: async () => {
      const { data, error } = await identity.supabase.rpc("is_app_host");
      if (error) {
        // Before the hosts migration runs: fall back to "hosts an event already".
        const { count } = await identity.supabase
          .from("event_hosts")
          .select("event_id", { count: "exact", head: true })
          .eq("user_id", identity.uid!);
        return (count ?? 0) > 0;
      }
      return data === true;
    },
  });
}

/** Events this host can run: all of them (RLS returns every event to a host). */
export function useMyEvents(identity: Identity, enabled = true) {
  return useQuery({
    queryKey: ["my-events", identity.uid],
    enabled: identity.kind === "clerk" && enabled,
    queryFn: async () => {
      const { data, error } = await identity.supabase
        .from("events")
        .select("*")
        .order("created_at", { ascending: false });
      if (error) throw error;
      return data as EventRow[];
    },
  });
}

export interface HostContextValue {
  identity: Identity;
  event: EventRow;
  teams: TeamRow[];
  missions: MissionRow[];
  submissions: SubmissionRow[];
  players: PlayerRow[];
  refresh: () => void;
}

const HostContext = createContext<HostContextValue | null>(null);
export const HostProvider = HostContext.Provider;

export function useHost(): HostContextValue {
  const v = useContext(HostContext);
  if (!v) throw new Error("useHost outside HostProvider");
  return v;
}
