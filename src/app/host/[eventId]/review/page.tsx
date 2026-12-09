"use client";

import { useEffect, useMemo, useState } from "react";
import { useHost } from "@/components/host-context";
import { useOverrideRequests } from "@/components/event-context";
import { TeamFilter } from "@/components/team-filter";
import { ReplaceRequests } from "./replace-requests";
import { MediaViewer, useViewer } from "@/components/media";
import { SubmissionCard } from "@/components/submission-card";
import { useSignedUrls, removeFiles } from "@/lib/supabase/storage";
import { errorMessage } from "@/lib/format";
import type { SubmissionRow } from "@/lib/types";
import { Button, Empty, ErrorBox, Input, PointsChip, Spinner, TeamDot, cx } from "@/components/ui";
import { CheckIcon, GridIcon, InboxIcon, XIcon } from "@/components/icons";
import { timeAgo } from "@/lib/format";
import { doneByAllTeams } from "@/lib/missions";
import type { MissionRow, PlayerRow, TeamRow } from "@/lib/types";

type Filter = "pending" | "all" | "approved" | "rejected" | "hidden";

/** Review queue: approve / reject / comment / ± points / hide / delete. */
export default function HostReview() {
  const { identity, event, submissions, missions, teams, players, refresh } = useHost();
  const [filter, setFilter] = useState<Filter>("pending");
  const [mode, setMode] = useState<"queue" | "grid">("queue");
  const [teamId, setTeamId] = useState<string | null>(null);
  const forTeam = useMemo(
    () => (teamId ? submissions.filter((s) => s.team_id === teamId) : submissions),
    [submissions, teamId],
  );
  const [error, setError] = useState<string | null>(null);
  const viewer = useViewer();
  const [byPoints, setByPoints] = useState(false);
  const [onlyAllDone, setOnlyAllDone] = useState(false);
  const missionById = useMemo(() => new Map(missions.map((m) => [m.id, m])), [missions]);
  // Always worked out from every team's submissions, whichever team is picked above.
  const allDone = useMemo(() => doneByAllTeams(missions, submissions, teams), [missions, submissions, teams]);
  const inAllDone = useMemo(() => forTeam.filter((s) => allDone.has(s.mission_id)), [forTeam, allDone]);

  // Team, then "done by all teams", then status, then the order.
  const list = useMemo(() => {
    const base = onlyAllDone ? inAllDone : forTeam;
    const byStatus = (() => {
      switch (filter) {
        case "pending": return base.filter((s) => s.status === "pending");
        case "approved": return base.filter((s) => s.status === "approved");
        case "rejected": return base.filter((s) => s.status === "rejected");
        case "hidden": return base.filter((s) => s.hidden);
        default: return base;
      }
    })();
    if (!byPoints) return byStatus;
    const points = (s: SubmissionRow) => missionById.get(s.mission_id)?.points ?? 0;
    // Highest-value missions first; ties keep the usual order.
    return byStatus
      .map((s, i) => ({ s, i }))
      .sort((a, b) => points(b.s) - points(a.s) || a.i - b.i)
      .map((x) => x.s);
  }, [forTeam, inAllDone, onlyAllDone, filter, byPoints, missionById]);

  const { data: urls } = useSignedUrls(list.map((s) => s.thumb_path));
  const requested = useOverrideRequests(event.id);
  const { data: requestUrls } = useSignedUrls(
    (requested.data ?? [])
      .filter((r) => r.status === "pending")
      .map((r) => submissions.find((s) => s.id === r.submission_id)?.thumb_path ?? null),
  );
  const teamById = useMemo(() => new Map(teams.map((t) => [t.id, t])), [teams]);
  const playerById = useMemo(() => new Map(players.map((p) => [p.user_id, p])), [players]);

  async function update(s: SubmissionRow, patch: Partial<SubmissionRow>): Promise<boolean> {
    setError(null);
    const { error } = await identity.supabase
      .from("submissions")
      .update({ ...patch, reviewed_at: new Date().toISOString(), reviewed_by: identity.uid })
      .eq("id", s.id);
    if (error) setError(errorMessage(error));
    refresh();
    return !error;
  }

  async function adjust(s: SubmissionRow, delta: number, reason: string) {
    setError(null);
    const { error } = await identity.supabase.from("point_adjustments").insert({
      event_id: event.id,
      team_id: s.team_id,
      submission_id: s.id,
      delta,
      reason,
    });
    if (error) setError(errorMessage(error));
    refresh();
  }

  async function destroy(s: SubmissionRow) {
    if (!confirm("Delete this submission and its media? The mission reopens for the team.")) return;
    await removeFiles(identity.supabase, [s.media_path, s.thumb_path]).catch(() => {});
    const { error } = await identity.supabase.from("submissions").delete().eq("id", s.id);
    if (error) setError(errorMessage(error));
    refresh();
  }

  const counted = onlyAllDone ? inAllDone : forTeam;
  const counts = {
    pending: counted.filter((s) => s.status === "pending").length,
    all: counted.length,
    approved: counted.filter((s) => s.status === "approved").length,
    rejected: counted.filter((s) => s.status === "rejected").length,
    hidden: counted.filter((s) => s.hidden).length,
  };

  return (
    <main className="p-4">
      <div className="mb-2">
        <TeamFilter teams={teams} value={teamId} onChange={setTeamId} />
      </div>
      <div className="mb-3 flex flex-wrap gap-1">
        {(Object.keys(counts) as Filter[]).map((f) => (
          <button
            key={f}
            onClick={() => setFilter(f)}
            className={cx("rounded-md px-3 py-1.5 text-sm font-bold", filter === f ? "bg-navy text-white" : "bg-white ring-1 ring-zinc-200")}
          >
            {f} ({counts[f]})
          </button>
        ))}
        {filter === "pending" && (
          <div className="flex shrink-0 overflow-hidden rounded-md ring-1 ring-zinc-300 sm:ml-auto" role="group" aria-label="Review layout">
            <button
              onClick={() => setMode("queue")}
              aria-pressed={mode === "queue"}
              className={cx("flex items-center gap-1.5 px-3 py-1.5 text-sm font-bold", mode === "queue" ? "bg-brand-600 text-white" : "bg-white text-zinc-600")}
            >
              <InboxIcon className="h-4 w-4" /> One at a time
            </button>
            <button
              onClick={() => setMode("grid")}
              aria-pressed={mode === "grid"}
              className={cx("flex items-center gap-1.5 px-3 py-1.5 text-sm font-bold", mode === "grid" ? "bg-brand-600 text-white" : "bg-white text-zinc-600")}
            >
              <GridIcon className="h-4 w-4" /> Grid
            </button>
          </div>
        )}
      </div>
      <div className="mb-3 flex flex-wrap gap-1">
        <button
          onClick={() => setByPoints((v) => !v)}
          aria-pressed={byPoints}
          className={cx("rounded-md px-3 py-1.5 text-sm font-bold", byPoints ? "bg-navy text-white" : "bg-white ring-1 ring-zinc-200")}
        >
          Most points first
        </button>
        <button
          onClick={() => setOnlyAllDone((v) => !v)}
          aria-pressed={onlyAllDone}
          className={cx("rounded-md px-3 py-1.5 text-sm font-bold", onlyAllDone ? "bg-navy text-white" : "bg-white ring-1 ring-zinc-200")}
        >
          Missions done by all teams ({inAllDone.length})
        </button>
      </div>
      {error && <div className="mb-3"><ErrorBox>{error}</ErrorBox></div>}
      <ReplaceRequests teamId={teamId} urls={requestUrls} onOpen={viewer.open} />
      {list.length === 0 ? (
        <Empty
          art="inbox"
          title={filter === "pending" ? "Queue is empty" : "Nothing here"}
          body={filter === "pending" ? "New submissions needing approval appear here live." : undefined}
        />
      ) : filter === "pending" && mode === "queue" ? (
        <ReviewQueue
          items={list}
          missionById={missionById}
          teamById={teamById}
          playerById={playerById}
          onOpen={viewer.open}
          onApprove={(s) => update(s, { status: "approved", points_awarded: missionById.get(s.mission_id)?.points ?? 0 })}
          onReject={(s, comment) => update(s, { status: "rejected", points_awarded: 0, host_comment: comment || s.host_comment })}
        />
      ) : (
        <ul className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {list.map((s) => {
            const mission = missionById.get(s.mission_id);
            return (
              <li key={s.id}>
                <SubmissionCard submission={s} mission={mission} team={teamById.get(s.team_id)} urls={urls} onOpen={viewer.open}>
                  <ReviewControls
                    s={s}
                    by={playerById.get(s.user_id)?.display_name}
                    missionPoints={mission?.points ?? 0}
                    onApprove={() => update(s, { status: "approved", points_awarded: mission?.points ?? 0 })}
                    onReject={(comment) => update(s, { status: "rejected", points_awarded: 0, host_comment: comment || s.host_comment })}
                    onComment={(c) => update(s, { host_comment: c })}
                    onHide={() => update(s, { hidden: !s.hidden })}
                    onAdjust={(d, r) => adjust(s, d, r)}
                    onDelete={() => destroy(s)}
                  />
                </SubmissionCard>
              </li>
            );
          })}
        </ul>
      )}
      <MediaViewer submission={viewer.current} onClose={viewer.close} />
    </main>
  );
}

function ReviewControls({
  s,
  by,
  missionPoints,
  onApprove,
  onReject,
  onComment,
  onHide,
  onAdjust,
  onDelete,
}: {
  s: SubmissionRow;
  by?: string;
  missionPoints: number;
  onApprove: () => void;
  onReject: (comment: string) => void;
  onComment: (c: string) => void;
  onHide: () => void;
  onAdjust: (delta: number, reason: string) => void;
  onDelete: () => void;
}) {
  const [comment, setComment] = useState(s.host_comment ?? "");
  const [bonus, setBonus] = useState("");
  const [more, setMore] = useState(false);

  return (
    <div className="space-y-2 border-t border-zinc-100 p-3">
      <p className="truncate text-xs text-zinc-500">by {by ?? "unknown"}</p>
      <div className="flex flex-wrap gap-2">
        {s.status !== "approved" && (
          <Button className="flex-1 py-2 text-sm" onClick={onApprove}><CheckIcon className="h-4 w-4" /> Approve +{missionPoints}</Button>
        )}
        {s.status !== "rejected" && (
          <Button variant="danger" className="flex-1 py-2 text-sm" onClick={() => onReject(comment)}><XIcon className="h-4 w-4" /> Reject</Button>
        )}
      </div>
      <button className="text-xs text-brand-600 underline" onClick={() => setMore((m) => !m)}>
        {more ? "Less" : "Comment, bonus, hide…"}
      </button>
      {more && (
        <div className="space-y-2">
          <div className="flex gap-2">
            <Input value={comment} onChange={(e) => setComment(e.target.value)} placeholder="Comment to the team" className="min-w-0 py-2 text-sm" />
            <Button variant="secondary" className="px-3 py-2 text-sm" onClick={() => onComment(comment)}>Save</Button>
          </div>
          <div className="flex gap-2">
            <Input type="number" value={bonus} onChange={(e) => setBonus(e.target.value)} placeholder="± points" className="min-w-0 py-2 text-sm" />
            <Button
              variant="secondary"
              className="px-3 py-2 text-sm"
              disabled={!bonus || Number(bonus) === 0}
              onClick={() => {
                onAdjust(Number(bonus), Number(bonus) > 0 ? "Bonus" : "Deduction");
                setBonus("");
              }}
            >
              Apply
            </Button>
          </div>
          <div className="flex gap-2">
            <Button variant="ghost" className="px-3 py-2 text-sm" onClick={onHide}>{s.hidden ? "Unhide from feed" : "Hide from feed"}</Button>
            <Button variant="ghost" className="ml-auto px-3 py-2 text-sm text-red-600" onClick={onDelete}>Delete</Button>
          </div>
        </div>
      )}
    </div>
  );
}

const SWIPE = 120;

/**
 * Pending submissions one at a time, with the full-size photo or video.
 * Keys: A or right arrow approves, R or left arrow rejects, S or down arrow skips.
 * On a phone, swipe a photo right to approve or left to reject.
 */
function ReviewQueue({
  items,
  missionById,
  teamById,
  playerById,
  onOpen,
  onApprove,
  onReject,
}: {
  items: SubmissionRow[];
  missionById: Map<string, MissionRow>;
  teamById: Map<string, TeamRow>;
  playerById: Map<string, PlayerRow>;
  onOpen: (s: SubmissionRow) => void;
  onApprove: (s: SubmissionRow) => Promise<boolean>;
  onReject: (s: SubmissionRow, comment: string) => Promise<boolean>;
}) {
  const [skipped, setSkipped] = useState<string[]>([]);
  const ordered = useMemo(() => {
    const later = new Set(skipped);
    return [...items.filter((s) => !later.has(s.id)), ...items.filter((s) => later.has(s.id))];
  }, [items, skipped]);
  const current = ordered[0];
  if (!current) return null;

  return (
    <div className="mx-auto w-full min-w-0 max-w-2xl">
      <p className="mb-2 text-sm text-zinc-600">
        <span className="font-bold text-navy">{ordered.length}</span> waiting for review
      </p>
      <QueueCard
        key={current.id}
        s={current}
        mission={missionById.get(current.mission_id)}
        team={teamById.get(current.team_id)}
        by={playerById.get(current.user_id)?.display_name}
        canSkip={ordered.length > 1}
        onOpen={() => onOpen(current)}
        onApprove={() => onApprove(current)}
        onReject={(c) => onReject(current, c)}
        onSkip={() => setSkipped((k) => [...k.filter((id) => id !== current.id), current.id])}
      />
      <p className="mt-3 hidden text-center text-xs text-zinc-500 md:block">
        Keyboard: <Kbd>A</Kbd> approve · <Kbd>R</Kbd> reject · <Kbd>S</Kbd> skip
      </p>
      <p className="mt-3 text-center text-xs text-zinc-500 md:hidden">Swipe a photo right to approve, left to reject.</p>
    </div>
  );
}

function Kbd({ children }: { children: React.ReactNode }) {
  return <kbd className="rounded border border-zinc-300 bg-white px-1.5 py-0.5 font-mono text-[11px] text-zinc-700">{children}</kbd>;
}

function QueueCard({
  s,
  mission,
  team,
  by,
  canSkip,
  onOpen,
  onApprove,
  onReject,
  onSkip,
}: {
  s: SubmissionRow;
  mission?: MissionRow;
  team?: TeamRow;
  by?: string;
  canSkip: boolean;
  onOpen: () => void;
  onApprove: () => Promise<boolean>;
  onReject: (comment: string) => Promise<boolean>;
  onSkip: () => void;
}) {
  const [comment, setComment] = useState("");
  const [busy, setBusy] = useState(false);
  const [dx, setDx] = useState(0);
  const [startX, setStartX] = useState<number | null>(null);
  const { data: urls } = useSignedUrls([s.media_path]);
  const src = s.media_path ? urls?.[s.media_path] : undefined;
  const swipeable = s.media_type !== "video";

  // Stays busy after a successful action until the item leaves the queue.
  async function act(kind: "approve" | "reject") {
    if (busy) return;
    setBusy(true);
    const ok = kind === "approve" ? await onApprove() : await onReject(comment);
    if (!ok) {
      setBusy(false);
      setDx(0);
    }
  }

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      const t = e.target as HTMLElement | null;
      if (e.metaKey || e.ctrlKey || e.altKey || t?.closest("input, textarea, select")) return;
      const k = e.key.toLowerCase();
      if (k === "a" || k === "arrowright") void act("approve");
      else if (k === "r" || k === "arrowleft") void act("reject");
      else if ((k === "s" || k === "arrowdown") && canSkip) onSkip();
      else return;
      e.preventDefault();
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  const tilt = Math.max(-1, Math.min(1, dx / SWIPE));
  return (
    <article className="min-w-0 overflow-hidden rounded-md border border-zinc-300 bg-white">
      {/* Not a <header>: this is a card heading, and it wraps instead of pushing the card wider. */}
      <div className="flex flex-wrap items-center gap-x-2 gap-y-1 px-4 py-3">
        {team && <TeamDot colour={team.colour} className="shrink-0" />}
        <span className="min-w-0 font-bold wrap-anywhere">{team?.name ?? "Team"}</span>
        <span className="min-w-0 text-sm text-zinc-500 wrap-anywhere">by {by ?? "unknown"} · {timeAgo(s.created_at)}</span>
        {mission && <PointsChip className="ml-auto shrink-0">{mission.points} pts</PointsChip>}
      </div>
      <div className="border-t border-zinc-200 px-4 py-2">
        <p className="font-semibold wrap-anywhere">{mission?.title ?? "Mission"}</p>
        {mission?.description && <p className="line-clamp-2 text-sm text-zinc-600 wrap-anywhere">{mission.description}</p>}
      </div>

      <div
        className="relative touch-pan-y select-none overflow-hidden bg-navy"
        onPointerDown={(e) => {
          if (!swipeable || busy) return;
          e.currentTarget.setPointerCapture(e.pointerId);
          setStartX(e.clientX);
        }}
        onPointerMove={(e) => startX !== null && setDx(e.clientX - startX)}
        onPointerUp={() => {
          if (startX === null) return;
          setStartX(null);
          if (dx > SWIPE) void act("approve");
          else if (dx < -SWIPE) void act("reject");
          else setDx(0);
        }}
        onPointerCancel={() => {
          setStartX(null);
          setDx(0);
        }}
      >
        <div
          className={startX === null ? "transition-transform duration-200" : undefined}
          style={{ transform: dx ? `translateX(${dx}px) rotate(${tilt * 4}deg)` : undefined }}
        >
          {s.media_type === "photo" ? (
            src ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={src} alt={mission?.title ?? ""} draggable={false} onDoubleClick={onOpen} className="max-h-[60vh] w-full max-w-full object-contain" />
            ) : (
              <div className="flex h-72 items-center justify-center text-white/70"><Spinner /></div>
            )
          ) : s.media_type === "video" ? (
            src ? (
              <video src={src} controls playsInline preload="metadata" className="max-h-[60vh] w-full max-w-full bg-black" />
            ) : (
              <div className="flex h-72 items-center justify-center text-white/70"><Spinner /></div>
            )
          ) : (
            <div className="flex min-h-48 flex-col justify-center px-6 py-10 text-white">
              <span className="text-xs font-bold uppercase tracking-wider text-white/60">Answer</span>
              <p className="mt-1 text-2xl font-bold wrap-anywhere">{s.text_answer}</p>
            </div>
          )}
        </div>
        {tilt > 0.3 && (
          <span className="pointer-events-none absolute left-4 top-4 border-2 border-green-400 bg-green-700/80 px-3 py-1 text-lg font-black text-white" style={{ opacity: tilt }}>
            APPROVE
          </span>
        )}
        {tilt < -0.3 && (
          <span className="pointer-events-none absolute right-4 top-4 border-2 border-white bg-brand-600/90 px-3 py-1 text-lg font-black text-white" style={{ opacity: -tilt }}>
            REJECT
          </span>
        )}
      </div>

      <div className="space-y-3 p-4">
        <Input value={comment} onChange={(e) => setComment(e.target.value)} placeholder="Reason, shown to the team if you reject (optional)" className="py-2 text-sm" />
        <div className="flex flex-wrap gap-2">
          <Button variant="danger" className="min-w-0 flex-1" onClick={() => act("reject")} disabled={busy}>
            <XIcon className="h-5 w-5" /> Reject
          </Button>
          {canSkip && (
            <Button variant="ghost" className="px-4" onClick={onSkip} disabled={busy}>
              Skip
            </Button>
          )}
          <Button className="min-w-0 flex-1 whitespace-nowrap" onClick={() => act("approve")} loading={busy}>
            {!busy && <CheckIcon className="h-5 w-5" />} Approve +{mission?.points ?? 0}
          </Button>
        </div>
      </div>
    </article>
  );
}
