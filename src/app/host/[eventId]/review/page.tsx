"use client";

import { useMemo, useState } from "react";
import { useHost } from "@/components/host-context";
import { MediaViewer, useViewer } from "@/components/media";
import { SubmissionCard } from "@/components/submission-card";
import { useSignedUrls, removeFiles } from "@/lib/supabase/storage";
import { errorMessage } from "@/lib/format";
import type { SubmissionRow } from "@/lib/types";
import { Button, Empty, ErrorBox, Input, cx } from "@/components/ui";

type Filter = "pending" | "all" | "approved" | "rejected" | "hidden";

/** Review queue: approve / reject / comment / ± points / hide / delete. */
export default function HostReview() {
  const { identity, event, submissions, missions, teams, players, refresh } = useHost();
  const [filter, setFilter] = useState<Filter>("pending");
  const [error, setError] = useState<string | null>(null);
  const viewer = useViewer();

  const list = useMemo(() => {
    switch (filter) {
      case "pending": return submissions.filter((s) => s.status === "pending");
      case "approved": return submissions.filter((s) => s.status === "approved");
      case "rejected": return submissions.filter((s) => s.status === "rejected");
      case "hidden": return submissions.filter((s) => s.hidden);
      default: return submissions;
    }
  }, [submissions, filter]);

  const { data: urls } = useSignedUrls(list.map((s) => s.thumb_path));
  const missionById = useMemo(() => new Map(missions.map((m) => [m.id, m])), [missions]);
  const teamById = useMemo(() => new Map(teams.map((t) => [t.id, t])), [teams]);
  const playerById = useMemo(() => new Map(players.map((p) => [p.user_id, p])), [players]);

  async function update(s: SubmissionRow, patch: Partial<SubmissionRow>) {
    setError(null);
    const { error } = await identity.supabase
      .from("submissions")
      .update({ ...patch, reviewed_at: new Date().toISOString(), reviewed_by: identity.uid })
      .eq("id", s.id);
    if (error) setError(errorMessage(error));
    refresh();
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

  const counts = {
    pending: submissions.filter((s) => s.status === "pending").length,
    all: submissions.length,
    approved: submissions.filter((s) => s.status === "approved").length,
    rejected: submissions.filter((s) => s.status === "rejected").length,
    hidden: submissions.filter((s) => s.hidden).length,
  };

  return (
    <main className="p-4">
      <div className="mb-3 flex flex-wrap gap-1">
        {(Object.keys(counts) as Filter[]).map((f) => (
          <button
            key={f}
            onClick={() => setFilter(f)}
            className={cx("rounded-full px-3 py-1.5 text-sm font-semibold", filter === f ? "bg-zinc-900 text-white" : "bg-white ring-1 ring-zinc-200")}
          >
            {f} ({counts[f]})
          </button>
        ))}
      </div>
      {error && <div className="mb-3"><ErrorBox>{error}</ErrorBox></div>}
      {list.length === 0 ? (
        <Empty title={filter === "pending" ? "Queue is empty" : "Nothing here"} body={filter === "pending" ? "New submissions needing approval appear here live." : undefined} />
      ) : (
        <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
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
      <p className="text-xs text-zinc-500">by {by ?? "unknown"}</p>
      <div className="flex gap-2">
        {s.status !== "approved" && (
          <Button className="flex-1 py-2 text-sm" onClick={onApprove}>✓ Approve +{missionPoints}</Button>
        )}
        {s.status !== "rejected" && (
          <Button variant="danger" className="flex-1 py-2 text-sm" onClick={() => onReject(comment)}>✕ Reject</Button>
        )}
      </div>
      <button className="text-xs text-indigo-600 underline" onClick={() => setMore((m) => !m)}>
        {more ? "Less" : "Comment, bonus, hide…"}
      </button>
      {more && (
        <div className="space-y-2">
          <div className="flex gap-2">
            <Input value={comment} onChange={(e) => setComment(e.target.value)} placeholder="Comment to the team" className="py-2 text-sm" />
            <Button variant="secondary" className="px-3 py-2 text-sm" onClick={() => onComment(comment)}>Save</Button>
          </div>
          <div className="flex gap-2">
            <Input type="number" value={bonus} onChange={(e) => setBonus(e.target.value)} placeholder="± points" className="py-2 text-sm" />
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
