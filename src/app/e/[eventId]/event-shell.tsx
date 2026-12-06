"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { useIdentity } from "@/lib/supabase/client";
import { setLastEventId } from "@/lib/session";
import { countdown } from "@/lib/format";
import {
  EventProvider,
  eventIsOpen,
  useBroadcasts,
  useEvent,
  useEventRealtime,
  useMissions,
  useMyPlayer,
  useSubmissions,
  useTeams,
  type EventContextValue,
} from "@/components/event-context";
import { TabBar } from "@/components/tab-bar";
import { UploadQueueBanner, useUploadQueue } from "@/components/upload-queue";
import { BroadcastBanner } from "@/components/broadcasts";
import { Loading, LinkButton } from "@/components/ui";
import type { SubmissionRow } from "@/lib/types";

export function EventShell({ eventId, children }: { eventId: string; children: React.ReactNode }) {
  const router = useRouter();
  const identity = useIdentity();

  const event = useEvent(eventId);
  const player = useMyPlayer(eventId);
  const teams = useTeams(eventId);
  const missions = useMissions(eventId);
  const submissions = useSubmissions(eventId);
  const broadcasts = useBroadcasts(eventId);
  useEventRealtime(eventId, identity);
  const uploads = useUploadQueue(eventId, identity);

  // Re-render each second for the countdown / open-state checks.
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);

  // Not a player here (or signed out): go join.
  useEffect(() => {
    if (identity.kind === "loading" || player.isPending) return;
    if (identity.kind === "none" || player.data === null) router.replace(`/join`);
  }, [identity.kind, player.isPending, player.data, router]);

  useEffect(() => {
    if (player.data) setLastEventId(eventId);
  }, [player.data, eventId]);

  const value = useMemo<EventContextValue | null>(() => {
    if (!event.data || !player.data || !teams.data || !missions.data || !submissions.data) return null;
    const team = teams.data.find((t) => t.id === player.data!.team_id);
    if (!team) return null;
    const mine = new Map<string, SubmissionRow>();
    for (const s of submissions.data) {
      if (s.team_id === team.id && s.status !== "rejected") mine.set(s.mission_id, s);
    }
    return {
      identity,
      event: event.data,
      player: player.data,
      team,
      teams: teams.data,
      missions: missions.data,
      submissions: submissions.data,
      broadcasts: broadcasts.data ?? [],
      mySubmissionByMission: mine,
      isOpen: eventIsOpen(event.data, now),
    };
  }, [identity, event.data, player.data, teams.data, missions.data, submissions.data, broadcasts.data, now]);

  if (event.isSuccess && event.data === null) {
    return (
      <main className="flex flex-1 flex-col items-center justify-center gap-4 p-6 text-center">
        <p className="text-lg font-semibold">Event not found</p>
        <LinkButton href="/join">Join with a code</LinkButton>
      </main>
    );
  }
  if (!value) return <Loading label="Loading your hunt…" />;

  const { event: e } = value;
  const banner = !value.isOpen
    ? e.status === "ended" || (e.ends_at && now >= new Date(e.ends_at).getTime())
      ? { tone: "bg-zinc-800", text: "The hunt has ended. Final standings are in." }
      : e.starts_at && now < new Date(e.starts_at).getTime()
        ? { tone: "bg-amber-600", text: `Starts in ${countdown(e.starts_at, now)}` }
        : { tone: "bg-amber-600", text: "The hunt isn't open yet." }
    : e.ends_at
      ? { tone: "bg-indigo-600", text: `⏱ ${countdown(e.ends_at, now)} left` }
      : null;

  return (
    <EventProvider value={value}>
      <div className="mx-auto flex w-full max-w-lg flex-1 flex-col pb-20">
        <header className="sticky top-0 z-20 bg-white/95 backdrop-blur">
          <div className="flex items-center gap-2 px-4 py-3">
            <span className="h-3 w-3 rounded-full" style={{ background: value.team.colour }} />
            <h1 className="truncate font-bold">{e.name}</h1>
            <span className="ml-auto truncate text-sm text-zinc-500">{value.team.name}</span>
          </div>
          {banner && <div className={`${banner.tone} px-4 py-1.5 text-center text-sm font-semibold text-white`}>{banner.text}</div>}
          <UploadQueueBanner pending={uploads.pending} active={uploads.active} />
          <BroadcastBanner broadcasts={value.broadcasts} />
        </header>
        {children}
      </div>
      <TabBar eventId={eventId} />
    </EventProvider>
  );
}
