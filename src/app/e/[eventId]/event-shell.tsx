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
  useComments,
  useLikes,
  useReactions,
  useOverrideRequests,
  usePlayers,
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
import { LinkButton, TeamDot } from "@/components/ui";
import { PlayerSkeleton } from "@/components/skeletons";
import { EALogo } from "@/components/brand";
import { ClockIcon } from "@/components/icons";
import { LiveMoments } from "@/components/live-moments";
import { WelcomeIntro } from "@/components/welcome-intro";
import { APP_NAME, APP_VERSION } from "@/lib/brand";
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
  const likes = useLikes(eventId);
  const comments = useComments(eventId);
  const reactions = useReactions(eventId);
  const overrides = useOverrideRequests(eventId);
  const players = usePlayers(eventId);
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
      likes: likes.data ?? [],
      comments: comments.data ?? [],
      reactions: reactions.data ?? [],
      overrides: overrides.data ?? [],
      players: players.data ?? [],
      mySubmissionByMission: mine,
      isOpen: eventIsOpen(event.data, now),
    };
  }, [identity, event.data, player.data, teams.data, missions.data, submissions.data, broadcasts.data, likes.data, comments.data, reactions.data, overrides.data, players.data, now]);

  if (event.isSuccess && event.data === null) {
    return (
      <main className="flex flex-1 flex-col items-center justify-center gap-4 p-6 text-center">
        <p className="text-lg font-semibold">Event not found</p>
        <LinkButton href="/join">Join with a code</LinkButton>
      </main>
    );
  }
  if (!value) return <PlayerSkeleton />;

  const { event: e } = value;
  const banner = !value.isOpen
    ? e.status === "ended" || (e.ends_at && now >= new Date(e.ends_at).getTime())
      ? { tone: "bg-navy", text: "The hunt has ended. Final standings are in." }
      : e.starts_at && now < new Date(e.starts_at).getTime()
        ? { tone: "bg-amber-600", text: `Starts in ${countdown(e.starts_at, now)}` }
        : { tone: "bg-amber-600", text: "The hunt isn't open yet." }
    : e.ends_at
      ? {
          tone: "bg-navy",
          text: (
            <span className="inline-flex items-center gap-1.5">
              <ClockIcon className="h-4 w-4" /> {countdown(e.ends_at, now)} left
            </span>
          ),
        }
      : null;

  return (
    <EventProvider value={value}>
      {/* The bar spans the whole screen; its content lines up with the page column below. */}
      <header className="sticky top-0 z-20 w-full border-b border-zinc-200 bg-white/95 backdrop-blur">
        <div className="mx-auto w-full max-w-lg md:max-w-3xl">
          <div className="flex items-center gap-3 px-4 py-2">
            <EALogo mark className="h-9 shrink-0" />
            <div className="min-w-0 flex-1 leading-tight">
              <p className="truncate text-[10px] font-bold uppercase tracking-wider text-brand-600">{APP_NAME}</p>
              <h1 className="truncate text-base font-bold">{e.name}</h1>
              {/* The team gets its own row, so a long name wraps instead of being cut off; the version sits at the right. */}
              <div className="mt-0.5 flex items-start justify-between gap-3">
                <p className="flex min-w-0 items-start gap-1.5 text-sm text-zinc-600">
                  <TeamDot colour={value.team.colour} className="mt-1" />
                  <span className="min-w-0 wrap-anywhere">{value.team.name}</span>
                </p>
                <p className="shrink-0 pt-0.5 text-[11px] text-zinc-400">Version {APP_VERSION}</p>
              </div>
            </div>
          </div>
          {banner && <div className={`${banner.tone} px-4 py-1.5 text-center text-sm font-semibold text-white`}>{banner.text}</div>}
          <UploadQueueBanner pending={uploads.pending} active={uploads.active} />
          <BroadcastBanner broadcasts={value.broadcasts} />
        </div>
      </header>
      <div className="mx-auto flex w-full min-w-0 max-w-lg flex-1 flex-col pb-[calc(5rem+env(safe-area-inset-bottom))] md:max-w-3xl">
        {children}
      </div>
      <TabBar eventId={eventId} />
      <LiveMoments />
      <WelcomeIntro eventId={eventId} />
    </EventProvider>
  );
}
