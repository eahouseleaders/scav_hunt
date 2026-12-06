"use client";

import { useEffect, useRef, useState } from "react";
import { useEventContext, useLeaderboard } from "@/components/event-context";
import { CameraIcon, TrophyIcon } from "./icons";

interface Moment {
  id: number;
  kind: "lead" | "post";
  text: string;
}

const SHOW_MS = 5000;

/**
 * Short banners for things happening in the hunt right now: a team takes the
 * lead, or another team posts. Nothing fires for what was already there when
 * the page opened.
 */
export function LiveMoments() {
  const { event, team, teams, missions, submissions } = useEventContext();
  const lb = useLeaderboard(event.id);
  const [moment, setMoment] = useState<Moment | null>(null);
  const seen = useRef<Set<string> | null>(null);
  const leader = useRef<string | null | undefined>(undefined);
  const counter = useRef(0);

  const show = (kind: Moment["kind"], text: string) => setMoment({ id: ++counter.current, kind, text });

  // New posts from other teams.
  useEffect(() => {
    if (seen.current === null) {
      seen.current = new Set(submissions.map((s) => s.id));
      return;
    }
    const fresh = submissions.filter((s) => !seen.current!.has(s.id));
    for (const s of fresh) seen.current.add(s.id);
    const others = fresh.filter((s) => s.team_id !== team.id && !s.hidden && s.status !== "rejected");
    if (others.length === 0) return;
    const first = others[0];
    const who = teams.find((t) => t.id === first.team_id)?.name ?? "Another team";
    const what = missions.find((m) => m.id === first.mission_id)?.title;
    show("post", others.length > 1 ? `${others.length} new posts in the feed` : `${who} posted${what ? ` “${what}”` : ""}`);
  }, [submissions, team.id, teams, missions]);

  // Lead changes.
  const top = lb.data?.[0];
  const topId = top && top.total > 0 ? top.team_id : null;
  useEffect(() => {
    if (!lb.data) return;
    if (leader.current === undefined) {
      leader.current = topId;
      return;
    }
    if (topId && topId !== leader.current) {
      show("lead", topId === team.id ? "Your team took the lead!" : `${top?.name ?? "A team"} took the lead!`);
    }
    leader.current = topId;
  }, [lb.data, topId, top?.name, team.id]);

  useEffect(() => {
    if (!moment) return;
    const t = setTimeout(() => setMoment((m) => (m?.id === moment.id ? null : m)), SHOW_MS);
    return () => clearTimeout(t);
  }, [moment]);

  if (!moment) return null;
  const Icon = moment.kind === "lead" ? TrophyIcon : CameraIcon;
  return (
    <div className="pointer-events-none fixed inset-x-0 top-16 z-40 flex justify-center px-4" role="status" aria-live="polite">
      <div
        key={moment.id}
        className="moment-in flex items-center gap-2 border-l-4 border-brand-600 bg-navy px-4 py-2.5 text-sm font-bold text-white shadow-lg"
      >
        <Icon className="h-5 w-5 shrink-0 text-brand-400" />
        {moment.text}
      </div>
    </div>
  );
}
