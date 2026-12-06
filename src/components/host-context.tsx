"use client";

import { createContext, useContext } from "react";
import { useQuery } from "@tanstack/react-query";
import type { Identity } from "@/lib/supabase/client";
import type { EventRow, MissionRow, PlayerRow, SubmissionRow, TeamRow } from "@/lib/types";

export function useIsHost(eventId: string, identity: Identity) {
  return useQuery({
    queryKey: ["is-host", eventId, identity.uid],
    enabled: identity.kind === "clerk",
    queryFn: async () => {
      const { data, error } = await identity.supabase
        .from("event_hosts")
        .select("role")
        .eq("event_id", eventId)
        .eq("user_id", identity.uid!)
        .maybeSingle();
      if (error) throw error;
      return data?.role ?? null;
    },
  });
}

export function useMyEvents(identity: Identity) {
  return useQuery({
    queryKey: ["my-events", identity.uid],
    enabled: identity.kind === "clerk",
    queryFn: async () => {
      const { data, error } = await identity.supabase
        .from("events")
        .select("*, event_hosts!inner(user_id)")
        .eq("event_hosts.user_id", identity.uid!)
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
