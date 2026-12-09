"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useQueryClient } from "@tanstack/react-query";
import { useIdentity } from "@/lib/supabase/client";
import {
  useEvent,
  useEventRealtime,
  useMissions,
  usePlayers,
  useSubmissions,
  useTeams,
  useOverrideRequests,
  keys,
} from "@/components/event-context";
import { HostProvider, useIsHost } from "@/components/host-context";
import { Badge, cx } from "@/components/ui";
import { HostSkeleton } from "@/components/skeletons";

const nav = [
  { slug: "", label: "Settings" },
  { slug: "missions", label: "Missions" },
  { slug: "teams", label: "Teams" },
  { slug: "review", label: "Review" },
  { slug: "players", label: "Players" },
  { slug: "reports", label: "Reports" },
  { slug: "upload-test", label: "Upload test" },
];

export function HostShell({ eventId, children }: { eventId: string; children: React.ReactNode }) {
  const path = usePathname();
  const identity = useIdentity();
  const qc = useQueryClient();

  const role = useIsHost(eventId, identity);
  const event = useEvent(eventId);
  const teams = useTeams(eventId);
  const missions = useMissions(eventId);
  const submissions = useSubmissions(eventId);
  const players = usePlayers(eventId);
  const overrides = useOverrideRequests(eventId);
  useEventRealtime(eventId, identity);

  if (identity.kind === "loading" || role.isPending) return <HostSkeleton />;
  if (identity.kind !== "clerk" || !role.data) {
    return <p className="p-6 text-center text-zinc-600">You aren&apos;t a host of this event.</p>;
  }
  if (!event.data || !teams.data || !missions.data || !submissions.data || !players.data) return <HostSkeleton />;

  const pending =
    submissions.data.filter((s) => s.status === "pending").length +
    (overrides.data ?? []).filter((r) => r.status === "pending").length;
  const refresh = () => {
    for (const k of [keys.event, keys.teams, keys.missions, keys.submissions, keys.leaderboard, keys.players, keys.overrides]) {
      qc.invalidateQueries({ queryKey: k(eventId) });
    }
  };

  return (
    <HostProvider
      value={{
        identity,
        event: event.data,
        teams: teams.data,
        missions: missions.data,
        submissions: submissions.data,
        players: players.data,
        refresh,
      }}
    >
      <div className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1 px-4 pt-4">
        {/* On phones the name takes its own line (two at most); status, code and the link share the next. */}
        <h1 className="line-clamp-2 w-full min-w-0 text-xl font-black wrap-anywhere sm:w-auto sm:truncate">{event.data.name}</h1>
        <Badge tone={event.data.status === "live" ? "green" : event.data.status === "ended" ? "zinc" : "amber"}>
          {event.data.status}
        </Badge>
        <span className="font-mono text-sm text-zinc-500">{event.data.join_code}</span>
        <Link
          href={`/join?code=${encodeURIComponent(event.data.join_code)}`}
          className="ml-auto shrink-0 text-sm font-semibold text-brand-600 underline-offset-4 hover:underline"
        >
          Switch to player mode
        </Link>
      </div>
      <nav className="flex flex-wrap gap-1.5 px-4 pt-3">
        {nav.map((n) => {
          const href = `/host/${eventId}${n.slug ? `/${n.slug}` : ""}`;
          const active = n.slug ? path.startsWith(href) : path === href;
          return (
            <Link
              key={n.slug}
              href={href}
              className={cx(
                "shrink-0 rounded-md px-3 py-1.5 text-sm font-bold",
                active ? "bg-brand-600 text-white" : "bg-white text-zinc-600 ring-1 ring-zinc-200",
              )}
            >
              {n.label}
              {n.slug === "review" && pending > 0 && (
                <span className="ml-1.5 rounded-full bg-amber-400 px-1.5 text-xs text-black">{pending}</span>
              )}
            </Link>
          );
        })}
      </nav>
      {children}
    </HostProvider>
  );
}
